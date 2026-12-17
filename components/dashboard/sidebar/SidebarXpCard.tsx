'use client';

import Link from 'next/link';
import { Zap } from '@/components/icons';
import type { LevelInfo } from '@/lib/types';

export function SidebarXpCard({
  level,
  collapsed,
  onNavigate,
}: {
  level: LevelInfo;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const progress = Math.min(100, Math.max(0, level.progress));
  const remainingLabel = level.nextXp
    ? `${level.xpToNext.toLocaleString()} XP to ${level.nextTitle}`
    : 'Max tier · priority payouts';

  if (collapsed) {
    const radius = 20;
    const circumference = 2 * Math.PI * radius;
    const offset = circumference * (1 - progress / 100);
    return (
      <div className="group relative mx-auto w-fit shrink-0">
        <Link
          href="/dashboard/rewards"
          onClick={onNavigate}
          title={`Level ${level.level} · ${level.title} — ${remainingLabel}`}
          aria-label={`Level ${level.level}, ${level.title}, ${progress}% to ${level.nextTitle ?? 'max tier'}`}
          className="relative mx-auto grid h-[52px] w-[52px] place-items-center rounded-full bg-[#11151E] transition hover:bg-[#151A24] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090B10]"
        >
          <svg viewBox="0 0 48 48" className="absolute inset-0 mx-auto h-[52px] w-[52px] -rotate-90" aria-hidden="true">
            <circle cx="24" cy="24" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="3" />
            <circle
              cx="24"
              cy="24"
              r={radius}
              fill="none"
              stroke="#4ef2c0"
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={offset}
              className="transition-[stroke-dashoffset] duration-700 ease-out"
              style={{ filter: 'drop-shadow(0 0 4px rgba(78,242,192,0.55))' }}
            />
          </svg>
          <span className="relative flex flex-col items-center leading-none">
            <Zap className="h-3.5 w-3.5 text-emerald-300" />
            <span className="mt-0.5 text-[8.5px] font-bold tabular-nums text-white">Lv {level.level}</span>
          </span>
        </Link>
      </div>
    );
  }

  return (
    <Link
      href="/dashboard/rewards"
      onClick={onNavigate}
      className="group block min-h-[44px] shrink-0 overflow-hidden rounded-2xl border border-white/[0.07] bg-[#11151E] p-4 transition hover:border-emerald-500/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090B10]"
    >
      <div className="flex items-center gap-3">
        <span className="relative grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-500/15 text-emerald-300">
          <Zap className="h-5 w-5" />
          <span className="absolute right-0.5 top-0.5 h-2 w-2 animate-pulse rounded-full bg-emerald-400 ring-2 ring-[#11151E]" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold leading-tight text-white">
            Lv {level.level} · {level.title}
          </p>
          <p className="mt-1 truncate text-[10px] leading-tight tabular-nums text-slate-400">{remainingLabel}</p>
        </div>
        <span className="shrink-0 rounded-lg bg-white/[0.06] px-2 py-1 text-[10px] font-semibold tabular-nums text-emerald-300">
          {progress}%
        </span>
      </div>
      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-white/[0.08]">
        <div
          className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-emerald-300 transition-all duration-700 ease-out"
          style={{ width: `${progress}%` }}
        />
      </div>
    </Link>
  );
}
