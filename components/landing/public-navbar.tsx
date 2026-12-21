'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, Menu, Wallet, X } from '@/components/icons';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { formatCents } from '@/lib/format';
import { useLandingSession } from './landing-session';

const LINKS = [
  { id: 'offers', label: 'Offers' },
  { id: 'calculator', label: 'Calculator' },
  { id: 'payouts', label: 'Payouts' },
  { id: 'faq', label: 'FAQ' },
] as const;

export function PublicNavbar({
  siteName,
  signedIn,
  balanceCents,
}: {
  siteName: string;
  signedIn: boolean;
  balanceCents: number;
}) {
  const [active, setActive] = useState<string>('offers');
  const [open, setOpen] = useState(false);
  const live = useLandingSession();
  const isSignedIn = live ? live.signedIn : signedIn;
  const shownBalance = live ? live.balanceCents : balanceCents;

  useEffect(() => {
    const sections = LINKS.map((link) => document.getElementById(link.id)).filter(
      (section): section is HTMLElement => Boolean(section),
    );
    if (!sections.length || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target.id) setActive(visible.target.id);
      },
      { rootMargin: '-40% 0px -50% 0px', threshold: [0, 0.15, 0.35, 0.6] },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  function scrollTo(id: string, event: React.MouseEvent<HTMLAnchorElement>) {
    event.preventDefault();
    setOpen(false);
    setActive(id);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <header className="sticky top-0 z-50 h-14 w-full border-b border-white/[0.07] bg-[#07080C]/80 backdrop-blur-xl sm:h-16">
      <div className="relative mx-auto flex h-full max-w-7xl items-center justify-between gap-2 px-4 sm:px-6">
        <Link
          href="/"
          onClick={(event) => {
            if (window.scrollY < 8) return;
            event.preventDefault();
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="flex min-h-[44px] shrink-0 items-center"
          aria-label={`${siteName} home`}
        >
          <BrandLogo siteName={siteName} markClassName="h-8 w-8" />
        </Link>

        <nav className="absolute left-1/2 hidden -translate-x-1/2 items-center gap-1 md:flex" aria-label="Page sections">
          {LINKS.map((link) => (
            <a
              key={link.id}
              href={`#${link.id}`}
              onClick={(event) => scrollTo(link.id, event)}
              aria-current={active === link.id ? 'location' : undefined}
              className={`rounded-full px-3.5 py-1.5 text-[13px] font-medium transition ${
                active === link.id
                  ? 'bg-white/[0.07] text-white'
                  : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
              }`}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1.5 sm:gap-2">
          {isSignedIn ? (
            <>
              <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/[0.08] px-3 py-1.5 text-xs font-semibold tabular-nums text-emerald-300 sm:inline-flex">
                <Wallet className="h-3.5 w-3.5" />
                {formatCents(shownBalance)}
              </span>
              <Link
                href="/dashboard"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-3.5 text-[13px] font-semibold text-[#04130D] shadow-[0_0_24px_rgba(16,185,129,0.28)] transition-all hover:brightness-110 active:scale-[0.98]"
              >
                <span className="hidden sm:inline">Open Dashboard</span>
                <span className="sm:hidden">Dashboard</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/login"
                className="hidden min-h-[44px] items-center px-3.5 text-[13px] font-medium text-slate-300 transition hover:text-white sm:inline-flex"
              >
                Sign in
              </Link>
              <Link
                href="/signup"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-3.5 text-[13px] font-semibold text-[#04130D] shadow-[0_0_24px_rgba(16,185,129,0.28)] transition-all hover:brightness-110 active:scale-[0.98]"
              >
                Start earning
                <ArrowRight className="hidden h-3.5 w-3.5 sm:block" />
              </Link>
            </>
          )}

          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-label={open ? 'Close menu' : 'Open menu'}
            aria-expanded={open}
            className="grid h-11 w-11 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-slate-200 transition hover:border-white/20 hover:text-white md:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {open && (
          <div className="absolute inset-x-3 top-[calc(100%+0.5rem)] z-50 rounded-2xl border border-white/[0.09] bg-[#0B0E14]/95 p-2 shadow-[0_24px_70px_rgba(0,0,0,0.75)] backdrop-blur-xl md:hidden">
            <nav className="grid gap-0.5" aria-label="Mobile sections">
              {LINKS.map((link) => (
                <a
                  key={link.id}
                  href={`#${link.id}`}
                  onClick={(event) => scrollTo(link.id, event)}
                  className={`flex min-h-[44px] items-center rounded-xl px-3.5 text-sm font-medium transition ${
                    active === link.id ? 'bg-emerald-500/[0.1] text-emerald-200' : 'text-slate-300 hover:bg-white/[0.05]'
                  }`}
                >
                  {link.label}
                </a>
              ))}
            </nav>
            <div className="mt-2 grid gap-2 border-t border-white/[0.06] p-1 pt-3">
              {isSignedIn ? (
                <>
                  <span className="inline-flex items-center gap-2 px-2.5 text-xs text-slate-400">
                    <Wallet className="h-3.5 w-3.5 text-emerald-300" />
                    Available balance: <span className="font-semibold tabular-nums text-emerald-300">{formatCents(shownBalance)}</span>
                  </span>
                  <Link
                    href="/dashboard"
                    onClick={() => setOpen(false)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-4 text-sm font-semibold text-[#04130D]"
                  >
                    Open Dashboard <ArrowRight className="h-4 w-4" />
                  </Link>
                </>
              ) : (
                <>
                  <Link
                    href="/login"
                    onClick={() => setOpen(false)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/[0.09] bg-white/[0.03] px-4 text-sm font-medium text-slate-200"
                  >
                    Sign in
                  </Link>
                  <Link
                    href="/signup"
                    onClick={() => setOpen(false)}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-4 text-sm font-semibold text-[#04130D]"
                  >
                    Create account <ArrowRight className="h-4 w-4" />
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  );
}
