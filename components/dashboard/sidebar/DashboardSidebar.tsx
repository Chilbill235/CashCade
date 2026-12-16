'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { PanelLeftClose, PanelLeftOpen, Search, X } from '@/components/icons';
import { BrandMark } from '@/components/brand-mark';
import { useLive } from '@/components/live-provider';
import { SidebarNavItem } from './SidebarNavItem';
import { SidebarXpCard } from './SidebarXpCard';
import { SidebarUserFooter } from './SidebarUserFooter';
import {
  SIDEBAR_TONES,
  isNavActive,
  sidebarGroupsFor,
  type SidebarBadgeKey,
} from './nav-config';

const COLLAPSED_KEY = 'sidebar_collapsed';
const LEGACY_COLLAPSED_KEY = 'cashcade:sidebar:collapsed';

function compactCount(value: number) {
  if (value <= 0) return null;
  return value > 99 ? '99+' : String(value);
}

export function DashboardSidebar({
  siteName,
  account,
  onOpenPalette,
  onLogout,
  mobileOpen,
  onMobileClose,
}: {
  siteName: string;
  account: { username: string; email: string; role: string };
  onOpenPalette: () => void;
  onLogout: () => void;
  mobileOpen: boolean;
  onMobileClose: () => void;
}) {
  const pathname = usePathname();
  const { snapshot, connected } = useLive();
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    try {
      const stored =
        window.localStorage.getItem(COLLAPSED_KEY) ?? window.localStorage.getItem(LEGACY_COLLAPSED_KEY);
      setCollapsed(stored === '1' || stored === 'true');
    } catch {
      /* storage blocked */
    }
    setReady(true);
  }, []);

  const toggleCollapse = useCallback(() => {
    setCollapsed((value) => {
      const next = !value;
      try {
        window.localStorage.setItem(COLLAPSED_KEY, next ? '1' : '0');
      } catch {
        /* storage blocked */
      }
      return next;
    });
  }, []);

  // Desktop shortcut: Ctrl/Cmd+B or [ toggles the rail from anywhere.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      const target = event.target as HTMLElement | null;
      const typing = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable),
      );
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        toggleCollapse();
        return;
      }
      if (event.key === '[' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        toggleCollapse();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleCollapse]);

  // Mobile drawer: lock page scroll and close on Escape.
  useEffect(() => {
    if (!mobileOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onMobileClose();
    }
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [mobileOpen, onMobileClose]);

  // Route changes always close the mobile drawer.
  useEffect(() => {
    onMobileClose();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  const liveRole = snapshot.account.role || account.role;
  const username = snapshot.account.username || account.username;
  const email = snapshot.account.email || account.email;
  const level = snapshot.level;
  const groups = sidebarGroupsFor(liveRole);

  const badgeFor = (key?: SidebarBadgeKey): string | null => {
    if (key === 'owner-alerts') return compactCount(snapshot.adminUnread);
    if (key === 'unread') return compactCount(snapshot.stats.unread);
    if (key === 'support') return compactCount(snapshot.supportUnread ?? 0);
    if (key === 'pending') return snapshot.stats.pendingWithdrawals > 0 ? '•' : null;
    if (key === 'daily') return snapshot.stats.dailyAvailable ? '•' : null;
    if (key === 'offers') return snapshot.stats.offersAvailable > 0 ? '•' : null;
    return null;
  };

  const livePillTitle = 'Real-time server & postback sync active';

  const mobileDrawer =
    mounted && mobileOpen
      ? createPortal(
          <div className="fixed inset-0 z-[75] lg:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
            <button
              type="button"
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
              onClick={onMobileClose}
              aria-label="Close navigation"
            />
            <div className="animate-sidebar-drawer-in absolute inset-y-0 left-0 z-10 flex w-[288px] max-w-[85vw] flex-col border-r border-white/10 bg-[#090B10] pb-[calc(0.75rem+env(safe-area-inset-bottom))] shadow-[20px_0_60px_rgba(0,0,0,0.85)]">
              <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3.5">
                <Link href="/dashboard" className="flex min-w-0 items-center gap-2.5" onClick={onMobileClose}>
                  <BrandMark className="h-9 w-9 shrink-0" />
                  <span className="min-w-0">
                    <span className="block truncate text-[9px] font-semibold uppercase tracking-[0.14em] text-slate-600">
                      Dashboard
                    </span>
                    <span className="h-display block truncate text-[16px] font-semibold text-white">{siteName}</span>
                  </span>
                </Link>
                <span
                  title={livePillTitle}
                  className="flex shrink-0 items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] px-2 py-1 text-[9px] font-medium text-slate-500"
                >
                  <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'animate-pulse bg-emerald-400' : 'bg-slate-600'}`} />
                  {connected ? 'live' : 'sync'}
                </span>
                <button
                  type="button"
                  onClick={onMobileClose}
                  aria-label="Close navigation"
                  className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/10 text-slate-400 transition hover:border-white/20 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  onMobileClose();
                  onOpenPalette();
                }}
                className="mx-3 mt-3 flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl border border-white/[0.08] bg-[#11151E] px-3 text-left text-[11px] text-slate-500 transition hover:border-emerald-500/30 hover:bg-[#161B26] hover:text-slate-300"
              >
                <Search className="h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 flex-1 truncate">Search or jump to...</span>
                <kbd className="kbd ml-auto">⌘K</kbd>
              </button>

              <nav className="no-scrollbar sidebar-nav-scroll mt-3 min-h-0 flex-1 space-y-4 overflow-y-auto overflow-x-hidden overscroll-contain px-3 pb-2">
                {groups.map((group) => {
                  const groupActive = group.items.some((item) => isNavActive(pathname, item.href, item.exact));
                  const tone = SIDEBAR_TONES[group.tone];
                  return (
                    <section key={group.id}>
                      <p
                        className={`mb-1.5 flex items-center gap-2 px-2 text-[10px] font-semibold uppercase tracking-[0.16em] ${
                          groupActive ? tone.accentText : 'text-slate-600'
                        }`}
                      >
                        {groupActive && <span className={`h-1 w-1 rounded-full ${tone.accentDot}`} aria-hidden="true" />}
                        {group.label}
                        <span className="h-px flex-1 bg-gradient-to-r from-white/[0.07] to-transparent" aria-hidden="true" />
                      </p>
                      <div className="space-y-0.5">
                        {group.items.map((item) => (
                          <SidebarNavItem
                            key={item.href}
                            item={item}
                            active={isNavActive(pathname, item.href, item.exact)}
                            collapsed={false}
                            mobile
                            badge={badgeFor(item.badge)}
                            onNavigate={onMobileClose}
                          />
                        ))}
                      </div>
                    </section>
                  );
                })}
              </nav>

              <div className="mt-1 shrink-0 space-y-2 border-t border-white/[0.06] px-3 pt-3">
                <SidebarXpCard level={level} collapsed={false} onNavigate={onMobileClose} />
                <SidebarUserFooter
                  username={username}
                  email={email}
                  role={liveRole}
                  collapsed={false}
                  onLogout={onLogout}
                  onNavigate={onMobileClose}
                />
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <aside
        className={`sticky left-0 top-0 z-40 hidden h-dvh max-h-dvh shrink-0 flex-col self-start border-r border-white/[0.06] bg-[#090B10]/85 py-4 lg:flex ${
          collapsed ? 'px-2' : 'px-3'
        } ${ready ? 'transition-[width,padding] duration-[250ms] ease-[cubic-bezier(0.22,1,0.36,1)]' : ''}`}
        style={{ width: collapsed ? 78 : 264 }}
        aria-label="Sidebar"
      >
        {collapsed ? (
          <div className="flex shrink-0 flex-col items-center gap-2">
            <Link
              href="/dashboard"
              aria-label={`${siteName} dashboard`}
              title={siteName}
              className="relative grid h-10 w-10 place-items-center"
            >
              <BrandMark className="h-9 w-9" />
              <span
                title={livePillTitle}
                className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#090B10] ${
                  connected ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]' : 'bg-slate-600'
                }`}
                aria-hidden="true"
              />
            </Link>
            <button
              type="button"
              onClick={toggleCollapse}
              aria-label="Expand sidebar (⌘B)"
              aria-expanded={false}
              title="Expand sidebar (⌘B)"
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-white"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="flex shrink-0 items-center gap-2 px-1">
            <Link
              href="/dashboard"
              aria-label={`${siteName} dashboard`}
              className="flex min-w-0 flex-1 items-center gap-2.5"
            >
              <BrandMark className="h-9 w-9 shrink-0" />
              <span className="h-display truncate text-[17px] font-semibold text-white">{siteName}</span>
            </Link>
            <span
              title={livePillTitle}
              className="flex shrink-0 items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] px-1.5 py-1 text-[9px] font-medium text-slate-500"
            >
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'animate-pulse bg-emerald-400' : 'bg-slate-600'}`} />
              {connected ? 'live' : 'sync'}
            </span>
            <button
              type="button"
              onClick={toggleCollapse}
              aria-label="Collapse sidebar (⌘B)"
              aria-expanded
              title="Collapse sidebar (⌘B)"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-white"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>
        )}

        {collapsed ? (
          <div className="group relative mx-auto mt-3.5 flex shrink-0 justify-center">
            <button
              type="button"
              onClick={onOpenPalette}
              aria-label="Quick Search & Jump (⌘K)"
              className="grid h-11 w-11 place-items-center rounded-xl border border-white/[0.08] bg-[#11151E] text-slate-400 transition hover:border-emerald-500/30 hover:bg-[#161B26] hover:text-white"
            >
              <Search className="h-4 w-4" />
            </button>
            <span
              role="tooltip"
              className="pointer-events-none invisible absolute left-full top-1/2 z-[70] ml-3 w-56 -translate-y-1/2 rounded-2xl border border-white/10 bg-[#0B0E14]/95 p-3 opacity-0 shadow-[0_22px_60px_-18px_rgba(0,0,0,0.95)] backdrop-blur-xl transition duration-100 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100"
            >
              <span className="block text-[12px] font-semibold text-white">Quick Search &amp; Jump</span>
              <span className="mt-0.5 block text-[10.5px] leading-relaxed text-slate-400">
                Jump to offers, payouts, settings or pages
              </span>
              <span className="mt-2 flex items-center justify-between border-t border-white/[0.07] pt-2 text-[9.5px] text-slate-500">
                Open command palette <kbd className="kbd">⌘K</kbd>
              </span>
            </span>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenPalette}
            aria-label="Search or jump to"
            className="mt-3.5 flex min-h-[42px] w-full shrink-0 items-center gap-2 rounded-xl border border-white/[0.08] bg-[#11151E] px-3 py-2.5 text-left text-[11px] text-slate-500 transition hover:border-emerald-500/30 hover:bg-[#161B26] hover:text-slate-300"
          >
            <Search className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Search or jump to...</span>
            <kbd className="kbd ml-auto">⌘K</kbd>
          </button>
        )}

        <nav
          className={`no-scrollbar sidebar-nav-scroll mt-3 min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-contain pb-1 ${
            collapsed ? 'space-y-2' : 'space-y-4'
          }`}
        >
          {groups.map((group, index) => {
            const groupActive = group.items.some((item) => isNavActive(pathname, item.href, item.exact));
            const tone = SIDEBAR_TONES[group.tone];
            return (
              <div key={group.id}>
                {collapsed ? (
                  index > 0 ? (
                    <span
                      aria-hidden="true"
                      className="mx-auto mb-1.5 block h-px w-6 bg-gradient-to-r from-transparent via-white/15 to-transparent"
                    />
                  ) : null
                ) : (
                  <p
                    className={`flex items-center gap-2 px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] ${
                      groupActive ? tone.accentText : 'text-slate-600'
                    }`}
                  >
                    {groupActive && <span className={`h-1 w-1 rounded-full ${tone.accentDot}`} aria-hidden="true" />}
                    {group.label}
                    <span className="h-px flex-1 bg-gradient-to-r from-white/[0.07] to-transparent" aria-hidden="true" />
                  </p>
                )}
                <div className={collapsed ? 'space-y-1' : 'space-y-0.5'}>
                  {group.items.map((item) => (
                    <SidebarNavItem
                      key={item.href}
                      item={item}
                      active={isNavActive(pathname, item.href, item.exact)}
                      collapsed={collapsed}
                      badge={badgeFor(item.badge)}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </nav>

        <div
          className={`mt-2 flex shrink-0 flex-col gap-2 border-t border-white/[0.06] pt-2.5 ${
            collapsed ? 'items-center' : ''
          }`}
        >
          <SidebarXpCard level={level} collapsed={collapsed} />
          <SidebarUserFooter
            username={username}
            email={email}
            role={liveRole}
            collapsed={collapsed}
            onLogout={onLogout}
          />
        </div>
      </aside>

      {mobileDrawer}
    </>
  );
}
