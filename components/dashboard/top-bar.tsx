'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Bell,
  Check,
  Copy,
  Crown,
  Download,
  History,
  LayoutGrid,
  LifeBuoy,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  ShieldHalf,
  Wallet,
  Wrench,
} from '@/components/icons';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { BalanceAmount } from '@/components/balance-display';
import { NotificationBell } from '@/components/dashboard/notification-bell';
import { canAccessAdmin } from '@/components/dashboard/nav-items';
import { useLive } from '@/components/live-provider';
import { formatCents } from '@/lib/format';

type TopBarProps = {
  siteName: string;
  account: { id: string; username: string; email: string; role: string };
  liveRole: string;
  maintenanceOn: boolean;
  currentLabel: string;
  onOpenPalette: () => void;
  onOpenMobileNav: () => void;
  logout: () => void;
};

export function DashboardTopBar({
  siteName,
  account,
  liveRole,
  maintenanceOn,
  currentLabel,
  onOpenPalette,
  onOpenMobileNav,
  logout,
}: TopBarProps) {
  const pathname = usePathname();
  const { snapshot, connected } = useLive();
  const [openMenu, setOpenMenu] = useState<'balance' | 'staff' | 'avatar' | null>(null);
  const [copied, setCopied] = useState(false);

  const adminAccess = canAccessAdmin(liveRole);
  const isOwner = liveRole === 'owner';
  const isAdmin = liveRole === 'admin';
  const isMod = liveRole === 'mod';
  const RoleIcon = isOwner ? Crown : isMod ? ShieldCheck : ShieldHalf;
  const RoleLabel = isOwner ? 'Owner' : isAdmin ? 'Admin' : 'Mod';
  const ConsoleLabel = isMod ? 'Mod Console' : 'Owner Console';
  const ConsoleIcon = isMod ? ShieldCheck : Crown;
  const staffMenuItems = [
    { href: '/dashboard/admin', label: ConsoleLabel, icon: ConsoleIcon, badge: 'alerts' as const },
    { href: '/dashboard/admin/alerts', label: 'Alert triage', icon: Bell, badge: 'alerts' as const },
    { href: '/dashboard/support', label: 'Live Support Desk', icon: LifeBuoy, badge: 'support' as const },
    { href: '/dashboard/withdrawals', label: 'Payout Queue', icon: Wallet, badge: null },
    ...(isOwner || isAdmin
      ? [{ href: '/dashboard/admin/maintenance', label: maintenanceOn ? 'Maintenance · Active' : 'Maintenance Status', icon: Wrench, badge: null }]
      : []),
  ];

  useEffect(() => {
    setOpenMenu(null);
  }, [pathname]);

  function copyId() {
    void navigator.clipboard?.writeText(account.id).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), 1500);
      },
      () => undefined,
    );
  }

  return (
    <>
      <header className="sticky top-0 z-40 shrink-0 border-b border-white/[0.07] bg-[#07080C]/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex h-14 w-full max-w-7xl items-center gap-2 px-3 sm:h-16 sm:gap-3 sm:px-6">
          {/* Left zone */}
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.025] text-slate-300 transition hover:border-white/20 hover:text-white lg:hidden"
            aria-label="Open navigation"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link
            href="/"
            className="flex min-h-[44px] min-w-0 shrink-0 items-center gap-2"
            aria-label={`${siteName} home`}
          >
            <BrandLogo
              siteName={siteName}
              markClassName="h-7 w-7 sm:h-8 sm:w-8"
              nameClassName="hidden font-display text-[14px] font-semibold tracking-[-0.03em] text-white sm:inline"
            />
            <span className="hidden truncate text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-600 xl:inline">
              {currentLabel}
            </span>
          </Link>

          {/* AVAILABLE balance pill */}
          <div className="relative min-w-0">
            <button
              type="button"
              onClick={() => setOpenMenu((value) => (value === 'balance' ? null : 'balance'))}
              className="flex min-h-[44px] items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/[0.08] px-2.5 text-left transition hover:border-emerald-500/40 hover:bg-emerald-500/[0.12] sm:gap-2 sm:px-3"
              aria-label="Available balance"
              aria-expanded={openMenu === 'balance'}
            >
              <span className="hidden text-[9px] font-semibold uppercase tracking-[0.14em] text-emerald-300/75 sm:inline">
                Available
              </span>
              <BalanceAmount cents={snapshot.balanceCents} className="num text-xs font-semibold text-emerald-300 sm:text-sm" />
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${connected ? 'live-dot bg-emerald-400' : 'bg-slate-600'}`}
                aria-hidden="true"
              />
            </button>
            {openMenu === 'balance' && (
              <>
                <button
                  type="button"
                  className="fixed inset-0 z-40 cursor-default"
                  onClick={() => setOpenMenu(null)}
                  aria-hidden="true"
                />
                <div className="absolute left-0 top-[calc(100%+0.5rem)] z-50 w-64 animate-pop-in overflow-hidden rounded-2xl border border-white/10 bg-[#0B0E14] p-3.5 shadow-[0_28px_70px_-24px_rgba(0,0,0,0.95)]">
                  <p className="label">Available balance</p>
                  <p className="num mt-1.5 text-2xl font-semibold text-white">{formatCents(snapshot.balanceCents)}</p>
                  <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2 text-[11px]">
                    <span className="flex items-center gap-1.5 text-slate-400">
                      <History className="h-3.5 w-3.5" /> Pending payouts
                    </span>
                    <span className="num font-semibold tabular-nums text-sky-300">{snapshot.stats.pendingWithdrawals}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3 py-2 text-[11px]">
                    <span className="text-slate-400">Lifetime earned</span>
                    <span className="num font-semibold tabular-nums text-slate-200">{formatCents(snapshot.lifetimeEarnedCents)}</span>
                  </div>
                  <Link
                    href="/dashboard/cashout"
                    onClick={() => setOpenMenu(null)}
                    className="btn-primary mt-3 min-h-[44px] w-full justify-center text-xs"
                  >
                    <Wallet className="h-3.5 w-3.5" /> Open cashout
                  </Link>
                </div>
              </>
            )}
          </div>

          {/* Center zone: Jump to ⌘K */}
          <div className="mx-auto hidden min-w-0 flex-1 justify-center md:flex">
            <button
              type="button"
              onClick={onOpenPalette}
              className="flex min-h-[40px] w-full max-w-[26rem] items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.025] px-3 text-left text-[12px] text-slate-500 transition hover:border-emerald-500/30 hover:bg-white/[0.045] hover:text-slate-300"
              aria-label="Open command palette"
            >
              <Search className="h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 flex-1 truncate">Jump to users, payouts, pages…</span>
              <kbd className="kbd shrink-0">⌘K</kbd>
            </button>
          </div>

          {/* Right zone */}
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={onOpenPalette}
              className="hidden h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.025] text-slate-300 transition hover:border-white/20 hover:text-white sm:grid md:hidden"
              aria-label="Search"
            >
              <Search className="h-4 w-4" />
            </button>

            {adminAccess && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu((value) => (value === 'staff' ? null : 'staff'))}
                  className={`flex min-h-[44px] items-center gap-1.5 rounded-xl border px-2 text-[11px] font-semibold transition sm:px-2.5 ${
                    isMod
                      ? 'border-emerald-500/30 bg-emerald-500/[0.12] text-emerald-300 hover:bg-emerald-500/[0.18]'
                      : 'border-amber-500/30 bg-amber-500/[0.12] text-amber-300 hover:bg-amber-500/[0.18]'
                  }`}
                  aria-label="Staff command menu"
                  aria-expanded={openMenu === 'staff'}
                >
                  <RoleIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">{isMod ? '🛡️ ' : ''}{RoleLabel}</span>
                  {snapshot.adminUnread > 0 && (
                    <span
                      className={`grid h-4 min-w-4 place-items-center rounded-full px-1 text-[9px] font-bold tabular-nums text-black ${
                        isMod ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                      title={`${snapshot.adminUnread} unread alert${snapshot.adminUnread === 1 ? '' : 's'}`}
                    >
                      {snapshot.adminUnread > 99 ? '99+' : snapshot.adminUnread}
                    </span>
                  )}
                  {snapshot.supportUnread > 0 && (
                    <span
                      className="grid h-4 min-w-4 place-items-center rounded-full bg-sky-400 px-1 text-[9px] font-bold tabular-nums text-black"
                      title={`${snapshot.supportUnread} unread support ticket${snapshot.supportUnread === 1 ? '' : 's'}`}
                    >
                      {snapshot.supportUnread > 99 ? '99+' : snapshot.supportUnread}
                    </span>
                  )}
                </button>
                {openMenu === 'staff' && (
                  <>
                    <button
                      type="button"
                      className="fixed inset-0 z-40 cursor-default"
                      onClick={() => setOpenMenu(null)}
                      aria-hidden="true"
                    />
                    <div className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-64 animate-pop-in overflow-hidden rounded-2xl border border-white/10 bg-[#0B0E14] p-1.5 shadow-[0_28px_70px_-24px_rgba(0,0,0,0.95)]">
                      <p className={`px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] ${isMod ? 'text-emerald-300/70' : 'text-amber-300/70'}`}>
                        {isMod ? 'Mod commands' : 'Staff commands'}
                      </p>
                      {staffMenuItems.map((item) => {
                        const count = item.badge === 'alerts' ? snapshot.adminUnread : item.badge === 'support' ? snapshot.supportUnread : 0;
                        return (
                          <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setOpenMenu(null)}
                            className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
                          >
                            <item.icon className={`h-3.5 w-3.5 ${isMod ? 'text-emerald-300/80' : 'text-amber-300/80'}`} />
                            <span className="min-w-0 flex-1 truncate">{item.label}</span>
                            {count > 0 && (
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[9px] font-bold tabular-nums ${
                                  item.badge === 'support'
                                    ? 'bg-sky-400/15 text-sky-300'
                                    : isMod
                                      ? 'bg-emerald-400/15 text-emerald-300'
                                      : 'bg-amber-400/15 text-amber-300'
                                }`}
                              >
                                {count}
                              </span>
                            )}
                          </Link>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}

            <Link
              href="/dashboard/cashout"
              className="hidden min-h-[44px] items-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-500/[0.15] px-2 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/[0.22] sm:flex sm:gap-1.5 sm:px-3 sm:text-xs"
            >
              <span className="truncate">Cash out</span>
              <ArrowUpRight className="hidden h-3.5 w-3.5 shrink-0 sm:block" />
            </Link>

            <NotificationBell />

            <div className="relative">
              <button
                type="button"
                onClick={() => setOpenMenu((value) => (value === 'avatar' ? null : 'avatar'))}
                className={`grid h-11 w-11 place-items-center rounded-xl font-display text-sm font-semibold ring-1 transition hover:ring-white/30 ${
                  isOwner
                    ? 'bg-amber-500/20 text-amber-300 ring-amber-500/25'
                    : isAdmin
                      ? 'bg-violet-500/20 text-violet-300 ring-violet-500/25'
                      : isMod
                        ? 'bg-emerald-500/20 text-emerald-300 ring-emerald-500/25'
                        : 'bg-emerald-500/15 text-emerald-300 ring-white/10'
                }`}
                aria-label="Account menu"
                aria-haspopup="true"
                aria-expanded={openMenu === 'avatar'}
              >
                {account.username.slice(0, 1).toUpperCase()}
              </button>
              {openMenu === 'avatar' && (
                <>
                  <button
                    type="button"
                    className="fixed inset-0 z-40 cursor-default"
                    onClick={() => setOpenMenu(null)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-72 animate-pop-in overflow-hidden rounded-2xl border border-white/10 bg-[#0B0E14] shadow-[0_28px_70px_-24px_rgba(0,0,0,0.95)]">
                    <div className="border-b border-white/[0.07] px-4 py-3.5">
                      <p className="flex items-center gap-2 text-sm font-semibold text-white">
                        {account.username}
                        <RoleBadge role={liveRole} compact />
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">{account.email}</p>
                      <button
                        type="button"
                        onClick={copyId}
                        className="mt-2 flex w-full min-h-[36px] items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 text-left font-mono text-[10px] text-slate-500 transition hover:text-slate-300"
                        title="Copy your user id"
                      >
                        <span className="min-w-0 flex-1 truncate">{account.id}</span>
                        {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                      </button>
                    </div>
                    <Link href="/dashboard/settings" onClick={() => setOpenMenu(null)} className="flex min-h-[44px] items-center gap-2.5 px-4 text-xs text-slate-300 transition hover:bg-white/[0.04]">
                      <Settings className="h-3.5 w-3.5" /> Account settings
                    </Link>
                    <Link href="/dashboard/security" onClick={() => setOpenMenu(null)} className="flex min-h-[44px] items-center gap-2.5 px-4 text-xs text-slate-300 transition hover:bg-white/[0.04]">
                      <ShieldCheck className="h-3.5 w-3.5" /> Security center
                    </Link>
                    <Link href="/install" onClick={() => setOpenMenu(null)} className="flex min-h-[44px] items-center gap-2.5 px-4 text-xs text-slate-300 transition hover:bg-white/[0.04]">
                      <Download className="h-3.5 w-3.5" /> Install app
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        onOpenMobileNav();
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-xs text-slate-300 transition hover:bg-white/[0.04] lg:hidden"
                    >
                      <LayoutGrid className="h-3.5 w-3.5" /> All sections
                    </button>
                    {adminAccess && (
                      <Link
                        href="/dashboard/admin"
                        onClick={() => setOpenMenu(null)}
                        className="flex min-h-[44px] items-center gap-2.5 border-t border-white/[0.06] px-4 text-xs font-semibold text-amber-300 transition hover:bg-amber-500/10"
                      >
                        <ConsoleIcon className="h-3.5 w-3.5" /> {ConsoleLabel}
                      </Link>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setOpenMenu(null);
                        logout();
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2.5 border-t border-white/[0.06] px-4 text-xs text-rose-300 transition hover:bg-rose-500/10"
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
    </>
  );
}

function RoleBadge({ role, compact }: { role: string; compact?: boolean }) {
  if (role === 'owner') {
    return (
      <span className={`pill border-amber-500/30 bg-amber-500/10 text-amber-300 ${compact ? '!px-1.5 !py-0.5 !text-[9px]' : ''}`}>
        <Crown className="h-3 w-3" /> Owner
      </span>
    );
  }
  if (role === 'admin') {
    return (
      <span className={`pill border-violet-400/30 bg-violet-400/10 text-violet-300 ${compact ? '!px-1.5 !py-0.5 !text-[9px]' : ''}`}>
        <ShieldHalf className="h-3 w-3" /> Admin
      </span>
    );
  }
  if (role === 'mod') {
    return (
      <span className={`pill border-emerald-400/30 bg-emerald-400/10 text-emerald-300 ${compact ? '!px-1.5 !py-0.5 !text-[9px]' : ''}`}>
        <ShieldCheck className="h-3 w-3" /> Mod
      </span>
    );
  }
  return (
    <span className={`pill border-white/10 bg-white/[0.04] text-slate-400 ${compact ? '!px-1.5 !py-0.5 !text-[9px]' : ''}`}>
      User
    </span>
  );
}
