'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { signOutToLogin } from '@/lib/logout-client';

import { SponsoredBreak } from '@/components/ads/sponsored-break';
import { PushPrompt } from '@/components/push-prompt';
import { SetPasswordPrompt } from '@/components/dashboard/set-password-prompt';
import {
  ArrowUpRight,
  BadgeDollarSign,
  Home,
  LayoutGrid,
  ReceiptText,
  Snowflake,
  Wallet,
  Wrench,
} from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { BalanceAmount } from '@/components/balance-display';
import { DashboardTopBar } from '@/components/dashboard/top-bar';
import { DashboardSidebar } from '@/components/dashboard/sidebar/DashboardSidebar';
import { CommandPalette } from '@/components/command-palette';
import { InstallPrompt } from '@/components/install-prompt';
import { ApprovalBanner } from '@/components/dashboard/approval-banner';
import { PwaTracker } from '@/components/pwa-tracker';
import { FirstOfferTour } from '@/components/tour/first-offer-tour';
import { isNavActive, sidebarGroupsFor } from '@/components/dashboard/nav-items';
import { formatDateTime } from '@/lib/format';

const MOBILE = [
  { href: '/', label: 'Home', icon: Home, exact: true },
  { href: '/dashboard/offers', label: 'Offers', icon: BadgeDollarSign },
  { href: '/dashboard/cashout', label: 'Cash out', icon: Wallet },
  { href: '/dashboard/withdrawals', label: 'Payouts', icon: ReceiptText },
];

export function DashboardShell({
  siteName,
  account,
  children,
  maintenanceOn = false,
}: {
  siteName: string;
  account: {
    id: string;
    username: string;
    email: string;
    referralCode: string;
    role: string;
    status: string;
    statusReason: string | null;
    statusUntil?: string | null;
  };
  children: React.ReactNode;
  maintenanceOn?: boolean;
}) {
  const pathname = usePathname();
  const { snapshot } = useLive();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((value) => !value);
      }
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    setMobileNavOpen(false);
  }, [pathname]);

  // Reloading after the page had picked up a horizontal overflow used to restore
  // the sideways scroll position, which pushed the sidebar off-screen and left
  // the header/content looking clipped. Lock the page back to x = 0 on every
  // navigation, reload and browser back/forward restore.
  useEffect(() => {
    const resetHorizontal = () => {
      if (window.scrollX === 0) return;
      const root = document.documentElement;
      const previous = root.style.scrollBehavior;
      root.style.scrollBehavior = 'auto';
      window.scrollTo(0, window.scrollY);
      root.style.scrollBehavior = previous;
    };
    resetHorizontal();
    const raf = window.requestAnimationFrame(resetHorizontal);
    const timer = window.setTimeout(resetHorizontal, 60);
    window.addEventListener('pageshow', resetHorizontal);
    window.addEventListener('load', resetHorizontal);
    return () => {
      window.cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.removeEventListener('pageshow', resetHorizontal);
      window.removeEventListener('load', resetHorizontal);
    };
  }, [pathname]);

  function logout() {
    void signOutToLogin();
  }

  const liveRole = snapshot.account.role || account.role;
  const liveStatus = snapshot.account.status || account.status;
  const liveReason = snapshot.account.statusReason ?? account.statusReason;
  const frozen = liveStatus === 'frozen' || liveStatus === 'timeout';
  const currentLabel =
    sidebarGroupsFor(liveRole)
      .flatMap((group) => group.items)
      .sort((a, b) => b.href.length - a.href.length)
      .find((item) => isNavActive(pathname, item.href, item.exact))?.label ?? 'Dashboard';
  const pendingWithdrawals = snapshot.stats.pendingWithdrawals > 0;

  return (
    <div className="relative min-h-dvh w-full max-w-full overflow-x-clip lg:flex">
      <PwaTracker />
      <a
        href="#dashboard-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[calc(var(--z-toast)+1)] focus:rounded-lg focus:bg-mint-400 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink-950"
      >
        Skip to content
      </a>

      <DashboardSidebar
        siteName={siteName}
        account={{ username: account.username, email: account.email, role: account.role }}
        onOpenPalette={() => setPaletteOpen(true)}
        onLogout={logout}
        mobileOpen={mobileNavOpen}
        onMobileClose={() => setMobileNavOpen(false)}
      />

      <div className="flex min-w-0 max-w-full flex-1 flex-col overflow-x-clip">
        <DashboardTopBar
          siteName={siteName}
          account={{
            id: account.id,
            username: account.username,
            email: account.email,
            role: account.role,
          }}
          liveRole={liveRole}
          maintenanceOn={maintenanceOn}
          currentLabel={currentLabel}
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenMobileNav={() => setMobileNavOpen(true)}
          logout={logout}
        />

        <main
          id="dashboard-main"
          className="relative isolate mx-auto w-full min-w-0 max-w-7xl overflow-x-clip px-4 pb-[calc(5.75rem+env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12"
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[460px] bg-[radial-gradient(700px_260px_at_50%_-10%,rgba(78,242,192,0.10),transparent_72%)]"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-24 top-24 -z-10 h-72 w-72 rounded-full bg-plum-500/[0.07] blur-3xl"
          />
          <div className="relative">
            {maintenanceOn && (
              <div className="mb-5 flex flex-wrap items-center gap-2.5 rounded-2xl border border-gold/25 bg-gold/[0.08] px-4 py-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gold/15 text-gold">
                  <Wrench className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-gold">Maintenance mode is on</p>
                  <p className="text-[11px] leading-relaxed text-slate-400">
                    Regular users see the maintenance page. You still have staff access.
                  </p>
                </div>
                <Link
                  href="/dashboard/admin/maintenance"
                  className="btn-ghost btn-sm text-gold hover:border-gold/35 hover:text-gold"
                >
                  Open controls
                </Link>
              </div>
            )}
            {/* One spaced stack instead of four cards each carrying its own
                bottom margin: the top of the dashboard stays even whether one
                prompt shows or three do. Required overlays (password, sign-in
                approval) render above this stack. */}
            <div className="mb-5 space-y-3 empty:mb-0">
              <ApprovalBanner />
              <PushPrompt configured={snapshot.providers.push} />
              <InstallPrompt siteName={siteName} />
            </div>
            <SetPasswordPrompt />
            {frozen && (
              <div className="mb-5 rounded-2xl border border-sky-400/25 bg-sky-400/[0.07] px-4 py-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="flex items-center gap-2 text-sm font-semibold text-sky-200">
                    <Snowflake className="h-4 w-4 shrink-0" /> {liveStatus === 'timeout' ? 'Account on timeout' : 'Account frozen'}
                  </span>
                  <span className="rounded-full bg-sky-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-200/90 ring-1 ring-sky-400/20">
                    Earning paused
                  </span>
                  <Link
                    href={`/suspended?state=${liveStatus === 'timeout' ? 'timeout' : 'frozen'}`}
                    className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-sky-200 underline-offset-2 hover:underline"
                  >
                    View status <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  {liveReason || (liveStatus === 'timeout' ? 'Earning and cashouts are paused for a short time.' : 'Earning and cashouts are paused while we review your account.')}
                </p>
                {account.statusUntil && new Date(account.statusUntil) > new Date() && (
                  <p suppressHydrationWarning className="mt-1 text-[11px] text-sky-200/80">
                    Lifts automatically on {formatDateTime(account.statusUntil)}.
                  </p>
                )}
                <a
                  href="mailto:team@cashcade.gg?subject=Frozen%20account"
                  className="mt-1.5 inline-block text-[11px] font-semibold text-mint-300 underline-offset-2 hover:underline"
                >
                  {liveStatus === 'timeout' ? 'View timeout details' : 'Appeal this freeze'}
                </a>
              </div>
            )}
            {children}
          </div>
        </main>
      </div>

      {/* Bottom tab bar: an active tab gets a filled pill behind the icon, the
          way native tab bars read, instead of a hairline that is invisible on
          an OLED phone in daylight. */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-[var(--z-fixed-nav)] border-t border-white/[0.1] bg-[#060a0e]/92 pb-[env(safe-area-inset-bottom)] shadow-[0_-22px_50px_-18px_rgba(0,0,0,0.98),inset_0_1px_0_0_rgba(255,255,255,0.06)] backdrop-blur-2xl lg:hidden"
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-10 -top-px h-px bg-gradient-to-r from-transparent via-mint-400/45 to-transparent"
        />
        <div className="mx-auto grid max-w-lg grid-cols-5 px-1.5 pt-1.5">
          {MOBILE.map((item) => {
            const active = isNavActive(pathname, item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`press relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070b0e] ${
                  active ? 'text-mint-300' : 'text-slate-400'
                }`}
              >
                <span
                  className={`grid h-7 w-12 place-items-center rounded-full transition-all duration-200 ${
                    active
                      ? 'bg-mint-400/[0.2] shadow-[0_0_22px_-4px_rgba(78,242,192,0.7)] ring-1 ring-mint-400/30'
                      : 'bg-transparent'
                  }`}
                >
                  <item.icon className={`h-5 w-5 transition-transform duration-200 ${active ? 'scale-110' : ''}`} />
                </span>
                {item.label}
                {pendingWithdrawals && item.href === '/dashboard/withdrawals' && !active && (
                  <span
                    className="absolute right-[calc(50%_-_1rem)] top-1 h-1.5 w-1.5 rounded-full bg-mint-400"
                    aria-hidden="true"
                  />
                )}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="All sections"
            aria-expanded={mobileNavOpen}
            className="press relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-medium whitespace-nowrap text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#070b0e]"
          >
            <span className="grid h-7 w-12 place-items-center rounded-full">
              <LayoutGrid className="h-5 w-5" />
            </span>
            More
          </button>
        </div>
      </nav>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <FirstOfferTour accountId={account.id} />

      {/* Rewarded break only — no third-party ad scripts are loaded anywhere.
          The component pauses itself on payout routes. */}
      <SponsoredBreak />
    </div>
  );
}
