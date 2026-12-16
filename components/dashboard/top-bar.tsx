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
import { BrandMark } from '@/components/brand-mark';
import { BalanceAmount } from '@/components/balance-display';
import { NotificationBell } from '@/components/dashboard/notification-bell';
import { canAccessAdmin } from '@/components/dashboard/nav-items';
import { useLive } from '@/components/live-provider';
import { formatCents } from '@/lib/format';

type TopBarProps = {
  account: { id: string; username: string; email: string; role: string };
  liveRole: string;
  maintenanceOn: boolean;
  currentLabel: string;
  onOpenPalette: () => void;
  onOpenMobileNav: () => void;
  logout: () => void;
};

export function DashboardTopBar({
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
  const RoleIcon = isOwner ? Crown : ShieldHalf;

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

          <Link href="/dashboard" className="hidden min-w-0 items-center gap-2.5 lg:flex">
            <BrandMark className="h-8 w-8 shrink-0" />
            <span className="min-w-0">
              <span className="block text-[9px] font-semibold uppercase tracking-[0.16em] text-slate-600">Dashboard</span>
              <span className="block truncate text-[13px] font-semibold leading-tight text-white">{currentLabel}</span>
            </span>
          </Link>

          <span className="hidden h-5 w-px bg-white/[0.08] lg:block" aria-hidden="true" />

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
          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onOpenPalette}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.025] text-slate-300 transition hover:border-white/20 hover:text-white md:hidden"
              aria-label="Search"
            >
              <Search className="h-4 w-4" />
            </button>

            {adminAccess && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setOpenMenu((value) => (value === 'staff' ? null : 'staff'))}
                  className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/[0.12] px-2 text-[11px] font-semibold text-amber-300 transition hover:bg-amber-500/[0.18] sm:px-2.5"
                  aria-label="Staff command menu"
                  aria-expanded={openMenu === 'staff'}
                >
                  <RoleIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="hidden sm:inline">{isOwner ? 'Owner' : 'Staff'}</span>
                  {snapshot.adminUnread > 0 && (
                    <span className="grid h-4 min-w-4 place-items-center rounded-full bg-amber-400 px-1 text-[9px] font-bold tabular-nums text-black">
                      {snapshot.adminUnread > 99 ? '99+' : snapshot.adminUnread}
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
                      <p className="px-3 pb-1 pt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-amber-300/70">
                        Staff commands
                      </p>
                      {[
                        { href: '/dashboard/admin', label: 'Trust & Safety Console', icon: ShieldHalf },
                        { href: '/dashboard/support', label: 'Live Support Desk', icon: LifeBuoy },
                        { href: '/dashboard/withdrawals', label: 'Payout Queue', icon: Wallet },
                        { href: '/dashboard/admin/maintenance', label: maintenanceOn ? 'Maintenance · Active' : 'Maintenance Status', icon: Wrench },
                      ].map((item) => (
                        <Link
                          key={item.href}
                          href={item.href}
                          onClick={() => setOpenMenu(null)}
                          className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
                        >
                          <item.icon className="h-3.5 w-3.5 text-amber-300/80" />
                          <span className="min-w-0 flex-1 truncate">{item.label}</span>
                          {item.href === '/dashboard/admin' && snapshot.adminUnread > 0 && (
                            <span className="rounded-full bg-amber-400/15 px-1.5 py-0.5 text-[9px] font-bold tabular-nums text-amber-300">
                              {snapshot.adminUnread}
                            </span>
                          )}
                        </Link>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            <Link
              href="/dashboard/cashout"
              className="flex min-h-[44px] items-center gap-1 rounded-xl border border-emerald-500/35 bg-emerald-500/[0.15] px-2 text-[11px] font-semibold text-emerald-300 transition hover:bg-emerald-500/[0.22] sm:gap-1.5 sm:px-3 sm:text-xs"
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
                  isOwner ? 'bg-amber-500/20 text-amber-300 ring-amber-500/25' : 'bg-emerald-500/15 text-emerald-300 ring-white/10'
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
                        <Crown className="h-3.5 w-3.5" /> Owner console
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
  return (
    <span className={`pill border-sky-400/30 bg-sky-400/10 text-sky-300 ${compact ? '!px-1.5 !py-0.5 !text-[9px]' : ''}`}>
      <ShieldHalf className="h-3 w-3" /> Mod
    </span>
  );
}
