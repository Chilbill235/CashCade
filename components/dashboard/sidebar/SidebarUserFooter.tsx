'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Crown, LogOut, Settings, ShieldCheck, ShieldHalf } from '@/components/icons';
import { useLive } from '@/components/live-provider';

function RoleBadge({ role }: { role: string }) {
  if (role === 'owner') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[9.5px] font-semibold text-amber-300">
        <Crown className="h-3 w-3" /> Owner
      </span>
    );
  }
  if (role === 'admin') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-violet-400/30 bg-violet-400/10 px-2 py-0.5 text-[9.5px] font-semibold text-violet-300">
        <ShieldHalf className="h-3 w-3" /> Admin
      </span>
    );
  }
  if (role === 'mod') {
    return (
      <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-400/30 bg-emerald-500/10 px-2 py-0.5 text-[9.5px] font-semibold text-emerald-300">
        <ShieldCheck className="h-3 w-3" /> Mod
      </span>
    );
  }
  return (
    <span className="inline-flex shrink-0 items-center rounded-full border border-white/10 bg-white/[0.04] px-2 py-0.5 text-[9.5px] font-semibold text-slate-300">
      Member
    </span>
  );
}

export function SidebarUserFooter({
  username,
  email,
  role,
  collapsed,
  onLogout,
  onNavigate,
}: {
  username: string;
  email: string;
  role: string;
  collapsed: boolean;
  onLogout: () => void;
  onNavigate?: () => void;
}) {
  const isOwner = role === 'owner';
  const isAdmin = role === 'admin';
  const isMod = role === 'mod';
  const isStaff = isOwner || isAdmin || isMod;
  const { snapshot } = useLive();
  const alertCount = isStaff ? (snapshot.adminUnread ?? 0) : 0;
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (!wrapRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    window.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (collapsed) {
    const showPopover = open;
    return (
      <div ref={wrapRef} className="relative mx-auto w-fit shrink-0">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          title={`${username} — account menu`}
          aria-label={`${username} — account menu`}
          aria-haspopup="menu"
          aria-expanded={showPopover}
          className="relative mx-auto grid h-11 w-11 place-items-center rounded-[14px] border border-white/[0.08] bg-[#11151E] transition-all duration-200 hover:border-emerald-500/35 hover:bg-[#151A24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090B10]"
        >
          <span
            className={`grid h-8 w-8 place-items-center rounded-[10px] font-display text-xs font-semibold transition group-hover:scale-105 ${
              isOwner ? 'bg-amber-500/20 text-amber-300' : isAdmin ? 'bg-violet-500/20 text-violet-300' : isMod ? 'bg-emerald-500/20 text-emerald-300' : 'bg-emerald-500/15 text-emerald-300'
            }`}
          >
            {username.slice(0, 1).toUpperCase()}
          </span>
        </button>

        {showPopover && (
          <div
            role="menu"
            aria-label="Account menu"
            className="animate-pop-in absolute bottom-0 left-full z-[75] ml-3 w-64 origin-bottom-left rounded-2xl border border-white/10 bg-[#0B0E14]/95 p-1.5 shadow-[0_22px_60px_-18px_rgba(0,0,0,0.95)] backdrop-blur-xl"
          >
            <div className="border-b border-white/[0.07] px-3 py-2.5">
              <p className="flex items-center gap-2 text-[12.5px] font-semibold text-white">
                <span className="truncate">{username}</span>
                <RoleBadge role={role} />
              </p>
              <p className="mt-1 truncate text-[10.5px] text-slate-500">{email}</p>
            </div>
            {isStaff && (
              <Link
                href="/dashboard/admin"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onNavigate?.();
                }}
                className="flex min-h-[44px] items-center gap-2.5 rounded-xl bg-amber-400/[0.06] px-3 text-xs font-semibold text-amber-200 transition hover:bg-amber-400/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0E14]"
              >
                {isMod ? <ShieldCheck className="h-3.5 w-3.5" /> : <Crown className="h-3.5 w-3.5" />}
                {isMod ? 'Mod console' : 'Owner console'}
                {alertCount > 0 && (
                  <span className="ml-auto grid h-[18px] min-w-[18px] place-items-center rounded-full bg-amber-400 px-1 text-[10px] font-bold leading-none tabular-nums text-[#1A1203]">
                    {alertCount > 99 ? '99+' : alertCount}
                  </span>
                )}
              </Link>
            )}
            <Link
              href="/dashboard/settings"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onNavigate?.();
              }}
              className="flex min-h-[44px] items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-slate-300 transition hover:bg-white/[0.05] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0E14]"
            >
              <Settings className="h-3.5 w-3.5" /> Account settings
            </Link>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                onLogout();
              }}
              className="flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-3 text-xs font-medium text-rose-300 transition hover:bg-rose-500/15 hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B0E14]"
            >
              <LogOut className="h-3.5 w-3.5" /> Sign out
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex shrink-0 items-center gap-3 rounded-2xl border border-white/[0.07] bg-[#11151E] p-3.5">
      <Link
        href="/dashboard/settings"
        onClick={onNavigate}
        aria-label={`${username} — account settings`}
        className={`relative grid h-10 w-10 shrink-0 place-items-center rounded-xl font-display text-sm font-semibold transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#11151E] ${
          isOwner
            ? 'bg-amber-500/20 text-amber-300'
            : isAdmin
              ? 'bg-violet-500/20 text-violet-300'
              : isMod
                ? 'bg-emerald-500/20 text-emerald-300'
                : 'bg-emerald-500/15 text-emerald-300'
        }`}
      >
        {username.slice(0, 1).toUpperCase()}
      </Link>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 truncate text-xs font-semibold text-white">
          <span className="truncate">{username}</span>
          {isStaff && <RoleBadge role={role} />}
        </p>
        <p className="mt-0.5 truncate text-[10px] text-slate-500">{email}</p>
      </div>
      <button
        type="button"
        onClick={onLogout}
        aria-label="Sign out"
        title="Sign out"
        className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-slate-500 transition-colors hover:bg-rose-500/15 hover:text-rose-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#11151E]"
      >
        <LogOut className="h-4 w-4" />
      </button>
    </div>
  );
}
