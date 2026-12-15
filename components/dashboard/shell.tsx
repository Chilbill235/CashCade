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
  Banknote,
  Bell,
  ChevronRight,
  Crown,
  Download,
  Gift,
  History,
  LayoutDashboard,
  LayoutGrid,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  ShieldHalf,
  Snowflake,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { NotificationBell } from '@/components/dashboard/notification-bell';
import { CommandPalette } from '@/components/command-palette';
import { InstallPrompt } from '@/components/install-prompt';
import { ApprovalBanner } from '@/components/dashboard/approval-banner';
import { PwaTracker } from '@/components/pwa-tracker';
import { FirstOfferTour } from '@/components/tour/first-offer-tour';
import { ALL_NAV, NAV_GROUPS, OWNER_NAV, canAccessAdmin, isNavActive, navGroupsFor } from '@/components/dashboard/nav-items';
import { formatCents, formatDateTime } from '@/lib/format';

const MOBILE = [
  { href: '/dashboard', label: 'Home', icon: LayoutDashboard, exact: true },
  { href: '/dashboard/offers', label: 'Offers', icon: Gift },
  { href: '/dashboard/cashout', label: 'Cash out', icon: Banknote },
  { href: '/dashboard/withdrawals', label: 'Payouts', icon: History },
];

export function DashboardShell({
  account,
  children,
  maintenanceOn = false,
}: {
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
  const { snapshot, connected } = useLive();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  // Collapsed rail: icons only, the content column takes the reclaimed width.
  // Read after mount so the server-rendered markup is always the expanded one.
  const [collapsed, setCollapsed] = useState(false);
  const [railReady, setRailReady] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem('cashcade:sidebar:collapsed') === '1');
    } catch {
      /* storage blocked */
    }
    setRailReady(true);
  }, []);

  function toggleRail() {
    setCollapsed((value) => {
      const next = !value;
      try {
        window.localStorage.setItem('cashcade:sidebar:collapsed', next ? '1' : '0');
      } catch {
        /* storage blocked */
      }
      return next;
    });
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((value) => !value);
      }
      if (event.key === 'Escape') {
        setMenuOpen(false);
        setMoreOpen(false);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Keep the page behind the mobile sheet from scrolling while it is open.
  useEffect(() => {
    if (!moreOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [moreOpen]);

  useEffect(() => {
    setMoreOpen(false);
    setMenuOpen(false);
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

  const level = snapshot.level;
  // Role changes arrive on the live stream, so navigation re-renders from the
  // snapshot instead of forcing a full page reload.
  const liveRole = snapshot.account.role || account.role;
  const groups = navGroupsFor(liveRole);
  // Owners get their console pinned to the top of the sidebar instead of
  // below the fold, where it would be hidden behind a scroll.
  const sidebarGroups = canAccessAdmin(liveRole) ? [OWNER_NAV, ...NAV_GROUPS] : NAV_GROUPS;
  const isOwner = liveRole === 'owner';
  const adminAccess = canAccessAdmin(liveRole);
  const liveStatus = snapshot.account.status || account.status;
  const liveReason = snapshot.account.statusReason ?? account.statusReason;
  const frozen = liveStatus === 'frozen';
  // The mobile app bar names the section you are in instead of repeating the
  // logo. Longest match wins so /dashboard/withdrawals/123 still reads
  // "Withdrawals".
  const currentLabel =
    [...ALL_NAV]
      .sort((a, b) => b.href.length - a.href.length)
      .find((item) => isNavActive(pathname, item.href, item.exact))?.label ?? 'Dashboard';
  const badgeFor = (badge?: 'unread' | 'pending' | 'daily' | 'owner-alerts') => {
    if (badge === 'owner-alerts' && snapshot.adminUnread > 0) {
      return snapshot.adminUnread > 99 ? '99+' : snapshot.adminUnread;
    }
    if (badge === 'unread' && snapshot.stats.unread > 0) {
      return snapshot.stats.unread > 99 ? '99+' : snapshot.stats.unread;
    }
    if (badge === 'pending' && snapshot.stats.pendingWithdrawals > 0) return '•';
    if (badge === 'daily' && snapshot.stats.dailyAvailable) return '•';
    return null;
  };

  return (
    <div className="relative min-h-dvh w-full max-w-full overflow-x-clip lg:flex">
      <PwaTracker />
      <a
        href="#dashboard-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-[80] focus:rounded-lg focus:bg-mint-400 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-ink-950"
      >
        Skip to content
      </a>
      {/* Sticky instead of fixed, and a real viewport height: the nav scrolls
          inside the rail, so the level card and account row are never pushed
          off the bottom of a short laptop screen. */}
      <aside
        className={`sticky left-0 top-0 z-40 hidden h-dvh max-h-dvh shrink-0 flex-col self-start overflow-hidden border-r border-white/[0.06] bg-ink-900/70 py-4 lg:flex ${
          collapsed ? 'px-2' : 'px-3.5'
        } ${railReady ? 'transition-[width,padding] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]' : ''}`}
        style={{ width: collapsed ? '4.75rem' : '17rem' }}
        aria-label="Sidebar"
      >
        <div className={`flex shrink-0 items-center ${collapsed ? 'flex-col gap-2' : 'gap-2'} px-1`}>
          <Link
            href="/dashboard"
            className={`flex min-w-0 items-center gap-2.5 ${collapsed ? 'justify-center' : 'flex-1'}`}
            aria-label="Cashcade dashboard"
            title={collapsed ? 'Cashcade' : undefined}
          >
            <span className="relative grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-xl bg-gradient-to-br from-mint-300 to-mint-500 font-display text-lg font-bold text-ink-950 shadow-glow">
              C
              <span className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/40 to-transparent opacity-50" aria-hidden="true" />
            </span>
            {!collapsed && <span className="h-display truncate text-lg font-semibold">Cashcade</span>}
          </Link>
          {!collapsed && (
            <span className="flex shrink-0 items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] px-1.5 py-1 text-[9px] font-medium text-slate-500">
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'animate-pulse bg-mint-400' : 'bg-slate-600'}`} />
              {connected ? 'live' : 'sync'}
            </span>
          )}
          <button
            type="button"
            onClick={toggleRail}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-white ${
              collapsed ? '' : 'ml-0.5'
            }`}
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        <button
          type="button"
          onClick={() => setPaletteOpen(true)}
          aria-label="Search or jump to"
          title={collapsed ? 'Search (⌘K)' : undefined}
          className={`mt-3.5 flex shrink-0 items-center rounded-xl border border-white/[0.07] bg-white/[0.025] text-left text-[11px] text-slate-500 transition hover:border-mint-400/30 hover:bg-white/[0.04] hover:text-slate-300 ${
            collapsed ? 'mx-auto h-9 w-9 justify-center' : 'gap-2 px-3 py-2'
          }`}
        >
          <Search className="h-3.5 w-3.5 shrink-0" />
          {!collapsed && (
            <>
              <span className="truncate">Search or jump to…</span>
              <kbd className="kbd ml-auto">⌘K</kbd>
            </>
          )}
        </button>

        <nav className="no-scrollbar mt-3 min-h-0 flex-1 space-y-3.5 overflow-y-auto overscroll-contain pb-1">
          {sidebarGroups.map((group) => (
            <div key={group.label}>
              {collapsed ? (
                <span
                  aria-hidden="true"
                  className="mx-auto mb-1.5 block h-px w-6 bg-gradient-to-r from-transparent via-white/15 to-transparent"
                />
              ) : (
                <p
                  className={`flex items-center gap-2 px-3 pb-1 text-[10px] font-semibold uppercase tracking-[0.16em] ${
                    group.items.some((item) => isNavActive(pathname, item.href, item.exact))
                      ? 'text-mint-300/80'
                      : 'text-slate-600'
                  }`}
                >
                  {group.items.some((item) => isNavActive(pathname, item.href, item.exact)) && (
                    <span className="h-1 w-1 rounded-full bg-mint-400" aria-hidden="true" />
                  )}
                  {group.label}
                  <span className="h-px flex-1 bg-gradient-to-r from-white/[0.07] to-transparent" aria-hidden="true" />
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isNavActive(pathname, item.href, item.exact);
                  const badge = badgeFor(item.badge);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={active ? 'page' : undefined}
                      aria-label={collapsed ? item.label : undefined}
                      title={collapsed ? item.label : undefined}
                      className={`nav-link group ${active ? 'nav-link-active' : ''} ${
                        collapsed ? 'justify-center px-0' : ''
                      }`}
                    >
                      <span
                        className={`grid h-6 w-6 shrink-0 place-items-center rounded-lg transition ${
                          active ? 'bg-mint-400/15' : 'group-hover:bg-white/[0.05]'
                        }`}
                      >
                        <item.icon
                          className={`h-4 w-4 transition ${
                            active ? 'text-mint-300' : 'text-slate-500 group-hover:text-slate-300'
                          }`}
                        />
                      </span>
                      {!collapsed && <span className="truncate">{item.label}</span>}
                      {badge != null &&
                        (collapsed ? (
                          <span
                            aria-hidden="true"
                            className="absolute right-2 top-1.5 h-1.5 w-1.5 rounded-full bg-mint-400"
                          />
                        ) : badge === '•' ? (
                          <span className="ml-auto grid h-4 w-4 shrink-0 place-items-center" aria-label="New">
                            <span className="h-2 w-2 rounded-full bg-mint-400 shadow-[0_0_10px_rgba(78,242,192,0.7)]" />
                          </span>
                        ) : (
                          <span className="ml-auto grid h-4 min-w-4 shrink-0 place-items-center rounded-full bg-mint-400 px-1 text-[10px] font-bold leading-none text-ink-950">
                            {badge}
                          </span>
                        ))}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Collapsed rail shows only the level icon. Text, percentage and the
            progress bar appear when the rail is open. */}
        <Link
          href="/dashboard/rewards"
          aria-label={`Level ${level.level}, ${level.title}, ${level.progress}% to the next tier`}
          title={collapsed ? `Level ${level.level} · ${level.title} · ${level.progress}%` : undefined}
          className={
            collapsed
              ? 'group mx-auto mt-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-white/[0.08] bg-gradient-to-br from-mint-400/[0.14] via-ink-900/40 to-plum-500/[0.14] transition hover:border-mint-400/35 hover:from-mint-400/[0.2]'
              : 'group mt-1 block shrink-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-gradient-to-br from-mint-400/[0.11] via-transparent to-plum-500/[0.12] p-3 transition hover:border-mint-400/30'
          }
        >
          {collapsed ? (
            <span className="grid h-8 w-8 place-items-center rounded-xl bg-mint-400/15 text-mint-300 shadow-[0_0_24px_-10px_rgba(78,242,192,0.8)] transition group-hover:scale-105">
              <Zap className="h-4 w-4" />
            </span>
          ) : (
            <>
              <div className="flex items-center gap-2.5">
                <span className="relative grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-mint-400/15 text-mint-300">
                  <Zap className="h-4 w-4" />
                  <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 animate-pulse rounded-full bg-mint-400" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold leading-tight text-white">
                    Lv {level.level} · {level.title}
                  </p>
                  <p className="mt-1 truncate text-[10px] leading-none text-slate-500">
                    {level.nextXp ? `${level.xpToNext.toLocaleString()} XP to ${level.nextTitle}` : 'Max tier · priority payouts'}
                  </p>
                </div>
                <span className="num shrink-0 rounded-md bg-ink-950/40 px-1.5 py-0.5 text-[10px] font-semibold text-mint-300">{level.progress}%</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-mint-500 to-mint-300 transition-[width] duration-700"
                  style={{ width: `${level.progress}%` }}
                />
              </div>
            </>
          )}
        </Link>

        {collapsed ? (
          <Link
            href="/dashboard/settings"
            aria-label={`${account.username} — account settings`}
            title={`${account.username} — account settings`}
            className="group mx-auto mt-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-white/[0.08] bg-white/[0.03] transition hover:border-mint-400/35 hover:bg-white/[0.055]"
          >
            <span
              className={`grid h-8 w-8 place-items-center rounded-xl font-display text-sm font-semibold transition group-hover:scale-105 ${
                isOwner ? 'bg-gold/20 text-gold' : 'bg-plum-500/20 text-plum-200'
              }`}
            >
              {account.username.slice(0, 1).toUpperCase()}
            </span>
          </Link>
        ) : (
          <div className="mt-2 flex shrink-0 items-center gap-2.5 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2.5">
            <Link
              href="/dashboard/settings"
              aria-label={`${account.username} — account settings`}
              className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg font-display text-sm font-semibold ${
                isOwner ? 'bg-gold/20 text-gold' : 'bg-plum-500/20 text-plum-200'
              }`}
            >
              {account.username.slice(0, 1).toUpperCase()}
            </Link>
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 truncate text-xs font-medium text-white">
                {account.username}
                {isOwner && <Crown className="h-3 w-3 shrink-0 text-gold" aria-label="Owner" />}
              </p>
              <p className="truncate text-[10px] text-slate-500">{account.email}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              className="ml-auto shrink-0 text-slate-500 transition hover:text-coral"
              aria-label="Sign out"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 max-w-full flex-1 flex-col">
        {/* No backdrop-filter here: a blur on a sticky bar is the usual cause of
            jumpy headers while scrolling on phones. */}
        <header className="sticky top-0 z-50 shrink-0 border-b border-white/[0.07] bg-ink-950/95 pt-[env(safe-area-inset-top)] shadow-[0_18px_50px_-42px_rgba(0,0,0,0.95)]">
          <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-3 px-4 sm:h-16 sm:px-6 lg:px-8">
            {/* Phones get an app bar that names the current section. The logo
                alone told you nothing once you were three taps deep. */}
            <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5 lg:hidden">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-mint-300 to-mint-500 font-display text-sm font-bold text-ink-950">
                C
              </span>
              <span className="min-w-0">
                <span className="block truncate text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-600">
                  Cashcade
                </span>
                <span className="block truncate text-[13px] font-semibold leading-tight text-white">{currentLabel}</span>
              </span>
            </Link>

            <div className="hidden items-center gap-2 lg:flex">
              <span className="label">Available</span>
              <span className="num text-lg font-semibold text-white">{formatCents(snapshot.balanceCents)}</span>
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'animate-pulse bg-mint-400' : 'bg-slate-600'}`} />
              <span className="ml-1 h-4 w-px bg-white/[0.08]" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="ml-1 flex items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2 py-1 text-[10px] text-slate-500 transition hover:border-white/20 hover:text-slate-300"
              >
                <Search className="h-3 w-3" />
                Jump to
                <kbd className="kbd">⌘K</kbd>
              </button>
            </div>

            <div className="ml-auto flex items-center gap-2">
              {/* Balance stays visible on every screen size so a phone user
                  always sees what is available without leaving the page. */}
              <Link
                href="/dashboard/cashout"
                className="flex items-center gap-1 rounded-full border border-mint-400/25 bg-mint-400/10 px-2.5 py-1.5 transition active:scale-95 lg:hidden"
                aria-label={`Balance ${formatCents(snapshot.balanceCents)} — cash out`}
              >
                <span className="num text-xs font-semibold text-mint-300">{formatCents(snapshot.balanceCents)}</span>
                <ArrowUpRight className="h-3 w-3 text-mint-300/70" />
              </Link>
              {adminAccess && (
                <Link
                  href="/dashboard/admin"
                  className="hidden items-center gap-1.5 rounded-xl border border-gold/25 bg-gold/10 px-2.5 py-2 text-[11px] font-semibold text-gold transition hover:bg-gold/20 sm:flex"
                  aria-label="Owner console"
                >
                  <Crown className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Owner</span>
                  {snapshot.adminUnread > 0 && (
                    <span className="grid h-4 min-w-4 place-items-center rounded-full bg-gold px-1 text-[9px] font-bold text-ink-950">
                      {snapshot.adminUnread > 99 ? '99+' : snapshot.adminUnread}
                    </span>
                  )}
                </Link>
              )}
              <Link
                href="/dashboard/cashout"
                className="hidden items-center gap-1.5 rounded-xl bg-mint-400/15 px-3 py-2 text-xs font-semibold text-mint-300 transition hover:bg-mint-400/25 lg:flex"
              >
                Cash out
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
              <NotificationBell />

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setMenuOpen((value) => !value)}
                  className="grid h-9 w-9 place-items-center rounded-xl bg-plum-500/20 font-display text-sm font-semibold text-plum-200 ring-1 ring-white/10 transition hover:ring-white/25"
                  aria-label="Account menu"
                  aria-haspopup="true"
                  aria-expanded={menuOpen}
                >
                  {account.username.slice(0, 1).toUpperCase()}
                </button>
                {menuOpen && (
                  <>
                    <button type="button" className="fixed inset-0 z-40 cursor-default" onClick={() => setMenuOpen(false)} aria-hidden />
                    <div className="absolute right-0 top-11 z-50 w-60 animate-pop-in overflow-hidden rounded-2xl border border-white/10 bg-ink-900 shadow-[0_28px_70px_-24px_rgba(0,0,0,0.95)] ring-1 ring-black/40">
                      <div className="border-b border-white/[0.06] px-4 py-3">
                        <p className="text-sm font-medium text-white">{account.username}</p>
                        <p className="truncate text-[11px] text-slate-500">{account.email}</p>
                        <p className="mt-1.5 font-mono text-[10px] text-slate-600">ref · {account.referralCode}</p>
                      </div>
                      <Link href="/dashboard/settings" className="flex items-center gap-2 px-4 py-2.5 text-xs text-slate-300 transition hover:bg-white/[0.04]">
                        <Settings className="h-3.5 w-3.5" /> Account settings
                      </Link>
                      <Link href="/install" className="flex items-center gap-2 px-4 py-2.5 text-xs text-slate-300 transition hover:bg-white/[0.04]">
                        <Download className="h-3.5 w-3.5" /> Install app
                      </Link>
                      <Link href="/dashboard/security" className="flex items-center gap-2 px-4 py-2.5 text-xs text-slate-300 transition hover:bg-white/[0.04]">
                        <Bell className="h-3.5 w-3.5" /> Security center
                      </Link>
                      {adminAccess && (
                        <Link
                          href="/dashboard/admin"
                          className="flex items-center gap-2 border-t border-white/[0.06] px-4 py-2.5 text-xs font-semibold text-gold transition hover:bg-gold/10"
                        >
                          <Crown className="h-3.5 w-3.5" /> Owner console
                          <span className="ml-auto rounded-full bg-gold/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide">
                            {liveRole}
                          </span>
                        </Link>
                      )}
                      <button
                        type="button"
                        onClick={logout}
                        className="flex w-full items-center gap-2 border-t border-white/[0.06] px-4 py-2.5 text-xs text-coral transition hover:bg-coral/10"
                      >
                        <LogOut className="h-3.5 w-3.5" /> Sign out
                      </button>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </header>

        <main id="dashboard-main" className="relative isolate mx-auto w-full min-w-0 max-w-7xl overflow-x-clip px-4 pb-28 pt-5 sm:px-6 sm:pt-6 lg:px-8 lg:pb-12">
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
              <Link href="/dashboard/admin/maintenance" className="btn-ghost btn-sm text-gold hover:border-gold/35 hover:text-gold">
                Open controls
              </Link>
            </div>
          )}
          {/* One spaced stack instead of four cards each carrying its own
              bottom margin: the top of the dashboard stays even whether one
              prompt shows or three do. Required overlays (password, sign-in
              approval) render above this stack. */}
          <div className="mb-5 space-y-3 empty:mb-0">
            <InstallPrompt />
            <ApprovalBanner />
            <PushPrompt configured={snapshot.providers.push} />
          </div>
          <SetPasswordPrompt />
          {frozen && (
            <div className="mb-5 rounded-2xl border border-sky-400/25 bg-sky-400/[0.07] px-4 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold text-sky-200">
                  <Snowflake className="h-4 w-4 shrink-0" /> Account frozen
                </span>
                <span className="rounded-full bg-sky-400/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-sky-200/90 ring-1 ring-sky-400/20">
                  Earning paused
                </span>
                <Link
                  href="/suspended?state=frozen"
                  className="ml-auto inline-flex items-center gap-1 text-[11px] font-semibold text-sky-200 underline-offset-2 hover:underline"
                >
                  View status <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                {liveReason || 'Earning and cashouts are paused while we review your account.'}
              </p>
              {account.statusUntil && new Date(account.statusUntil) > new Date() && (
                <p className="mt-1 text-[11px] text-sky-200/80">
                  Lifts automatically on {formatDateTime(account.statusUntil)}.
                </p>
              )}
              <a
                href="mailto:team@cashcade.gg?subject=Frozen%20account"
                className="mt-1.5 inline-block text-[11px] font-semibold text-mint-300 underline-offset-2 hover:underline"
              >
                Appeal this freeze
              </a>
            </div>
          )}
          {children}
          </div>
        </main>
      </div>

      {/* Solid background instead of a blur: this bar is mobile-only, and a
          full-width backdrop-filter is one of the most expensive things a phone
          can be asked to repaint on every scroll. */}
      {/* Bottom tab bar: an active tab gets a filled pill behind the icon, the
          way native tab bars read, instead of a hairline that is invisible on
          an OLED phone in daylight. */}
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.07] bg-ink-950/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-18px_40px_-30px_rgba(0,0,0,0.9)] lg:hidden"
      >
        <div className="grid grid-cols-5 px-1.5 pt-1.5">
          {MOBILE.map((item) => {
            const active = isNavActive(pathname, item.href, item.exact);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`press relative flex min-h-[3.25rem] flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium transition ${
                  active ? 'text-mint-300' : 'text-slate-500'
                }`}
              >
                <span
                  className={`grid h-7 w-12 place-items-center rounded-full transition ${
                    active ? 'bg-mint-400/15' : 'bg-transparent'
                  }`}
                >
                  <item.icon className={`h-[18px] w-[18px] transition-transform ${active ? 'scale-105' : ''}`} />
                </span>
                {item.label}
                {badgeFor(item.href === '/dashboard/withdrawals' ? 'pending' : undefined) && !active && (
                  <span className="absolute right-[calc(50%-1rem)] top-1 h-1.5 w-1.5 rounded-full bg-mint-400" aria-hidden="true" />
                )}
              </Link>
            );
          })}
          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More sections"
            aria-expanded={moreOpen}
            className="press relative flex min-h-[3.25rem] flex-col items-center justify-center gap-1 rounded-xl text-[10px] font-medium text-slate-500"
          >
            <span className="grid h-7 w-12 place-items-center rounded-full">
              <LayoutGrid className="h-[18px] w-[18px]" />
            </span>
            More
          </button>
        </div>
      </nav>

      {moreOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="All sections">
          <button type="button" className="absolute inset-0 bg-ink-950/70 backdrop-blur-sm" onClick={() => setMoreOpen(false)} aria-label="Close" />
          <div className="absolute inset-x-0 bottom-0 max-h-[88dvh] animate-sheet-up overflow-y-auto overscroll-contain rounded-t-3xl border-t border-white/10 bg-ink-900 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 shadow-[0_-30px_80px_-30px_rgba(0,0,0,1)]">
            <div className="sheet-handle mb-3" />
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="h-display text-base font-semibold">All sections</p>
                <p className="text-[10px] text-slate-500">Signed in as {account.username}</p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMoreOpen(false);
                    setPaletteOpen(true);
                  }}
                  className="flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.03] px-2.5 py-2 text-[11px] font-medium text-slate-300"
                >
                  <Search className="h-3.5 w-3.5" /> Search
                </button>
                <button type="button" onClick={() => setMoreOpen(false)} className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 text-slate-400" aria-label="Close menu">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* The rail (and its level card) is desktop-only, so phones get the
                same progress readout here. */}
            <Link
              href="/dashboard/rewards"
              onClick={() => setMoreOpen(false)}
              className="mt-3 block rounded-xl border border-white/[0.07] bg-gradient-to-br from-mint-400/[0.09] to-plum-500/[0.09] px-3 py-2.5"
            >
              <div className="flex items-center gap-2">
                <Zap className="h-3.5 w-3.5 shrink-0 text-mint-300" />
                <p className="min-w-0 flex-1 truncate text-xs font-semibold text-white">
                  Lv {level.level} · {level.title}
                </p>
                <span className="num shrink-0 text-[10px] font-semibold text-mint-300">{level.progress}%</span>
                <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-600" />
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-mint-500 to-mint-300"
                  style={{ width: `${level.progress}%` }}
                />
              </div>
              <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
                {level.nextXp
                  ? `${level.xpToNext.toLocaleString()} XP to ${level.nextTitle} · ${level.xp.toLocaleString()} XP earned`
                  : 'Max tier · priority payouts'}
              </p>
            </Link>

            {groups.map((group) => (
              <section key={group.label} className="mt-4">
                <p className="mb-1.5 flex items-center gap-2 px-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-600">
                  {group.label}
                  <span className="h-px flex-1 bg-gradient-to-r from-white/[0.07] to-transparent" aria-hidden="true" />
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {group.items.map((item) => {
                    const active = isNavActive(pathname, item.href, item.exact);
                    const badge = badgeFor(item.badge);
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setMoreOpen(false)}
                        aria-current={active ? 'page' : undefined}
                        className={`flex min-h-[3rem] items-center gap-2.5 rounded-xl border px-3 py-3 text-xs font-medium transition ${
                          active
                            ? 'border-mint-400/40 bg-gradient-to-r from-mint-400/[0.14] to-transparent text-mint-300'
                            : 'border-white/[0.07] bg-white/[0.025] text-slate-300 active:scale-[0.98]'
                        }`}
                      >
                        <item.icon className={`h-4 w-4 shrink-0 ${active ? 'text-mint-300' : 'text-slate-500'}`} />
                        <span className="truncate">{item.label}</span>
                        {badge === '•' ? (
                          <span className="ml-auto grid h-4 w-4 shrink-0 place-items-center" aria-label="New">
                            <span className="h-2 w-2 rounded-full bg-mint-400 shadow-[0_0_10px_rgba(78,242,192,0.7)]" />
                          </span>
                        ) : badge != null ? (
                          <span className="ml-auto grid h-4 min-w-4 shrink-0 place-items-center rounded-full bg-mint-400 px-1 text-[9px] font-bold leading-none text-ink-950">
                            {badge}
                          </span>
                        ) : (
                          <ChevronRight className="ml-auto h-3.5 w-3.5 shrink-0 text-slate-600" />
                        )}
                      </Link>
                    );
                  })}
                </div>
              </section>
            ))}

            <div className="mt-4 grid grid-cols-2 gap-2">
              <Link href="/dashboard/cashout" onClick={() => setMoreOpen(false)} className="btn-primary justify-center py-3 text-xs">
                Cash out {formatCents(snapshot.balanceCents)}
              </Link>
              <button type="button" onClick={logout} className="btn-ghost justify-center py-3 text-xs text-coral">
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </button>
            </div>
          </div>
        </div>
      )}

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <FirstOfferTour accountId={account.id} />

      {/* Rewarded break only — no third-party ad scripts are loaded anywhere.
          The component pauses itself on payout routes. */}
      <SponsoredBreak />
    </div>
  );
}
