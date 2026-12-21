'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Crown,
  Download,
  LayoutGrid,
  LogOut,
  Search,
  Settings,
  ShieldCheck,
  ShieldHalf,
  User as UserIcon,
} from '@/components/icons';
import { BalanceAmount } from '@/components/balance-display';
import { NotificationBell } from '@/components/dashboard/notification-bell';
import { useLive } from '@/components/live-provider';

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
  currentLabel,
  onOpenPalette,
  onOpenMobileNav,
  logout,
}: TopBarProps) {
  const pathname = usePathname();
  const { snapshot, connected } = useLive();
  const [openMenu, setOpenMenu] = useState<'avatar' | null>(null);
  const [copied, setCopied] = useState(false);
  const [shortcut, setShortcut] = useState('⌘K');

  const isOwner = liveRole === 'owner';
  const isAdmin = liveRole === 'admin';
  const isMod = liveRole === 'mod';

  useEffect(() => {
    setOpenMenu(null);
  }, [pathname]);

  useEffect(() => {
    const platform = `${navigator.platform ?? ''} ${navigator.userAgent ?? ''}`;
    if (!/Mac|iPhone|iPad|iPod/i.test(platform)) setShortcut('Ctrl K');
  }, []);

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
    <header className="sticky top-0 z-[var(--z-sticky)] w-full shrink-0 border-b border-white/[0.08] bg-[#07080c]/80 pt-[env(safe-area-inset-top)] shadow-[0_14px_34px_-28px_rgba(0,0,0,0.95),inset_0_-1px_0_0_rgba(78,242,192,0.05)] backdrop-blur-2xl">
      <div className="flex h-14 w-full items-center justify-between gap-2 px-3 sm:gap-3 sm:px-6">
        {/* Left zone: mobile drawer trigger, mobile brand mark, breadcrumb, AVAILABLE pill */}
        <div className="flex min-w-0 items-center gap-1 sm:gap-3">
          <button
            type="button"
            onClick={onOpenMobileNav}
            className="group relative inline-flex h-10 w-10 min-w-10 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-mint-400/25 bg-gradient-to-br from-[#121a24] via-[#0d121b] to-[#080b11] text-mint-200 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.09),0_10px_24px_-14px_rgba(78,242,192,0.55)] transition-all duration-200 hover:border-mint-400/55 hover:text-white hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.14),0_12px_28px_-12px_rgba(78,242,192,0.85)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] active:scale-95 lg:hidden"
            aria-label="Open navigation menu"
          >
            <span className="pointer-events-none absolute inset-x-2 top-0 h-px bg-gradient-to-r from-transparent via-white/35 to-transparent" aria-hidden="true" />
            <span className="flex w-[18px] flex-col gap-[4px]" aria-hidden="true">
              <span className="h-[2px] w-full rounded-full bg-current transition-transform duration-200 group-hover:translate-x-0.5" />
              <span className="h-[2px] w-[12px] rounded-full bg-current transition-all duration-200 group-hover:w-full" />
              <span className="h-[2px] w-[15px] rounded-full bg-current transition-all duration-200 group-hover:translate-x-0.5 group-hover:w-full" />
            </span>
          </button>

          <div className="hidden min-w-0 flex-col sm:flex">
            <span className="mb-1 text-[10px] font-bold uppercase leading-none tracking-[0.14em] text-slate-400/90">
              {siteName}
            </span>
            <span className="truncate text-sm font-bold leading-none tracking-tight text-white lg:text-[15px]">
              {currentLabel}
            </span>
          </div>

          <span className="mx-0.5 hidden h-6 w-px shrink-0 bg-white/[0.08] sm:block" aria-hidden="true" />

          <Link
            href="/dashboard/cashout"
            aria-label="Open Cashout"
            className="group inline-flex h-9 min-w-0 shrink items-center gap-1.5 rounded-full border border-emerald-500/30 bg-gradient-to-r from-[#0C1915] via-[#0E131B] to-[#0E1117] px-2.5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_0_20px_rgba(16,185,129,0.08)] transition-all duration-200 hover:border-emerald-400/60 hover:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.14),0_0_26px_rgba(16,185,129,0.18)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] active:scale-[0.98] sm:gap-2 sm:px-3"
          >
            <span className="hidden text-[10px] font-bold uppercase tracking-[0.12em] text-emerald-300/85 min-[420px]:inline sm:text-[11px]">
              Available
            </span>
            <BalanceAmount
              cents={snapshot.balanceCents}
              className="num whitespace-nowrap text-[13px] font-extrabold tabular-nums tracking-tight text-white min-[360px]:text-sm sm:text-[15px]"
            />
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span
                className={`h-2 w-2 rounded-full ${
                  connected
                    ? 'bg-emerald-400 shadow-[0_0_8px_#10B981]'
                    : 'bg-slate-600'
                }`}
              />
            </span>
          </Link>
        </div>

        {/* Center zone: desktop/tablet Jump to omnibox */}
        <div className="mx-2 hidden min-w-0 flex-1 justify-center md:flex">
          <button
            type="button"
            onClick={onOpenPalette}
            className="group flex h-9 w-full max-w-md items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#0E1117] px-3 text-xs text-slate-400 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)] transition-all duration-150 hover:border-white/[0.15] hover:bg-[#131822] hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
            aria-label="Open command palette"
          >
            <span className="flex min-w-0 items-center gap-2.5">
              <Search className="h-4 w-4 shrink-0 text-slate-400 transition-colors group-hover:text-emerald-400" />
              <span className="min-w-0 flex-1 truncate text-left">Jump to users, payouts, pages…</span>
            </span>
            <kbd className="shrink-0 rounded-md border border-white/[0.1] bg-[#171C26] px-1.5 py-0.5 font-mono text-[11px] text-slate-300 shadow-[0_1px_0_rgba(0,0,0,0.6)]">
              {shortcut}
            </kbd>
          </button>
        </div>

        {/* Right zone: mobile search, Cash out CTA, notification bell, avatar */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          <button
            type="button"
            onClick={onOpenPalette}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-[#0E1117] text-slate-300 transition-all hover:border-white/[0.15] hover:bg-[#151A24] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] active:scale-[0.97] md:hidden"
            aria-label="Open command palette"
          >
            <Search className="h-4 w-4" />
          </button>

          <Link
            href="/dashboard/cashout"
            aria-label="Cash out"
            className="group hidden h-9 shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-gradient-to-r from-emerald-400 to-teal-400 px-3.5 text-[#04130D] text-xs font-semibold tracking-tight shadow-[0_0_24px_rgba(16,185,129,0.22),inset_0_1px_0_0_rgba(255,255,255,0.4)] transition-all duration-150 hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] active:scale-[0.98] sm:inline-flex sm:text-sm"
          >
            <span className="hidden min-[420px]:inline">Cash out</span>
            <ArrowUpRight className="h-4 w-4 stroke-[2.5] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </Link>

          <NotificationBell />

          <div className="relative">
            <button
              type="button"
              onClick={() => setOpenMenu((value) => (value === 'avatar' ? null : 'avatar'))}
              className="group relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/[0.08] bg-gradient-to-br from-[#1B202E] via-[#131722] to-[#0E1117] text-sm font-extrabold text-white shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08)] transition-all duration-150 hover:border-emerald-400/45 hover:from-[#232A3C] hover:to-[#151A24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b] active:scale-[0.97]"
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
                  className="fixed inset-0 z-[var(--z-overlay-backdrop)] cursor-default"
                  onClick={() => setOpenMenu(null)}
                  aria-hidden="true"
                />
                <div className="absolute right-0 top-[calc(100%+0.5rem)] z-[var(--z-modal)] w-72 max-w-[calc(100vw-1rem)] animate-pop-in overflow-hidden rounded-2xl border border-white/10 bg-[#0B0E14] shadow-[0_28px_70px_-24px_rgba(0,0,0,0.95)]">
                  <div className="border-b border-white/[0.07] px-4 py-3.5">
                    <p className="flex items-center gap-2 text-sm font-semibold text-white">
                      {account.username}
                      <RoleBadge role={liveRole} compact />
                    </p>
                    <p className="mt-0.5 truncate text-[11px] text-slate-500">{account.email}</p>
                    <button
                      type="button"
                      onClick={copyId}
                      className="mt-2 flex min-h-[36px] w-full items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.025] px-2.5 text-left font-mono text-[10px] text-slate-500 transition hover:text-slate-300"
                      title="Copy your user id"
                    >
                      <span className="min-w-0 flex-1 truncate">{account.id}</span>
                      {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                    </button>
                  </div>
                  {(isOwner || isAdmin || isMod) && (
                    <Link
                      href="/dashboard/admin"
                      onClick={() => setOpenMenu(null)}
                      className="flex min-h-[44px] items-center gap-2.5 border-b border-white/[0.06] bg-amber-400/[0.05] px-4 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/[0.1]"
                    >
                      {isMod ? <ShieldCheck className="h-3.5 w-3.5" /> : <Crown className="h-3.5 w-3.5" />}
                      {isMod ? 'Mod console' : 'Owner console'}
                      {(snapshot.adminUnread ?? 0) > 0 && (
                        <span className="ml-auto grid h-[18px] min-w-[18px] place-items-center rounded-full bg-amber-400 px-1 text-[10px] font-bold leading-none tabular-nums text-[#1A1203]">
                          {(snapshot.adminUnread ?? 0) > 99 ? '99+' : snapshot.adminUnread}
                        </span>
                      )}
                    </Link>
                  )}
                  <Link
                    href="/dashboard/settings"
                    onClick={() => setOpenMenu(null)}
                    className="flex min-h-[44px] items-center gap-2.5 px-4 text-xs text-slate-300 transition hover:bg-white/[0.04]"
                  >
                    <Settings className="h-3.5 w-3.5" /> Account settings
                  </Link>
                  <Link
                    href="/dashboard/security"
                    onClick={() => setOpenMenu(null)}
                    className="flex min-h-[44px] items-center gap-2.5 px-4 text-xs text-slate-300 transition hover:bg-white/[0.04]"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" /> Security center
                  </Link>
                  <Link
                    href="/install"
                    onClick={() => setOpenMenu(null)}
                    className="flex min-h-[44px] items-center gap-2.5 px-4 text-xs text-slate-300 transition hover:bg-white/[0.04]"
                  >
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
      <UserIcon className="h-3 w-3" /> User
    </span>
  );
}
