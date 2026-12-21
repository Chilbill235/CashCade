'use client';

import { useEffect, useRef } from 'react';
import { Lock } from '@/components/icons';
import type { AdminSection, AdminTabMeta } from './admin-tabs';

export function AdminTabRail({
  tabs,
  active,
  onSelect,
  alertCount,
  reportCount,
  reviewCount,
  ipBanCount,
}: {
  tabs: AdminTabMeta[];
  active: AdminSection;
  onSelect: (key: AdminSection) => void;
  alertCount: number;
  reportCount: number;
  reviewCount?: number;
  ipBanCount: number;
}) {
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  useEffect(() => {
    const button = refs.current[active];
    if (button && typeof button.scrollIntoView === 'function') {
      button.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    }
  }, [active]);

  // Alt + 1..9 switches tabs quickly on desktop.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (!event.altKey || event.ctrlKey || event.metaKey) return;
      const match = /^[1-9]$/.test(event.key) ? Number(event.key) : null;
      if (match == null) return;
      const tab = tabs[match - 1];
      if (!tab) return;
      event.preventDefault();
      onSelect(tab.key);
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [tabs, onSelect]);

  const counts: Partial<Record<AdminSection, number>> = {
    alerts: alertCount,
    reports: reportCount,
    review: reviewCount ?? 0,
    'ip-bans': ipBanCount,
  };

  return (
    <div className="relative">
      <div
        className="overflow-x-auto no-scrollbar snap-x"
        role="tablist"
        aria-label="Trust and safety sections"
      >
        <div className="inline-flex w-max min-w-full gap-1 rounded-2xl border border-white/[0.07] bg-[#0E1117] p-1 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.04)]">
          {tabs.map((tab) => {
            const selected = active === tab.key;
            const count = counts[tab.key];
            return (
              <button
                key={tab.key}
                ref={(node) => {
                  refs.current[tab.key] = node;
                }}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onSelect(tab.key)}
                title={`${tab.label}${tab.locked ? ' · Owner / Admin only' : ''}${tab.key === 'overview' ? '' : ` (Alt + ${tabs.findIndex((item) => item.key === tab.key) + 1})`}`}
                className={`group relative flex min-h-[44px] shrink-0 snap-start items-center gap-2 rounded-xl px-2.5 text-[12px] font-semibold transition-all duration-200 sm:px-3.5 ${
                  selected
                    ? tab.locked
                      ? 'bg-white/[0.08] text-slate-200 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]'
                      : 'bg-gradient-to-b from-emerald-500/[0.2] to-emerald-500/[0.08] text-emerald-200 shadow-[inset_0_0_0_1px_rgba(16,185,129,0.28),0_10px_24px_-18px_rgba(16,185,129,0.7)]'
                    : tab.locked
                      ? 'text-slate-500 hover:bg-white/[0.045] hover:text-slate-300'
                      : 'text-slate-400 hover:bg-white/[0.045] hover:text-slate-100'
                }`}
              >
                <span
                  className={`icon-tile relative grid h-7 w-7 shrink-0 place-items-center rounded-lg border transition-all duration-200 ${
                    selected && !tab.locked
                      ? 'border-emerald-400/35 bg-emerald-500/[0.16] text-emerald-300 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),0_0_16px_-6px_rgba(52,211,153,0.7)]'
                      : 'border-white/[0.07] bg-white/[0.03] text-slate-400 group-hover:text-slate-100'
                  }`}
                >
                  <tab.icon className={`relative z-10 h-4 w-4 transition-transform duration-200 group-hover:scale-110 ${selected && !tab.locked ? 'drop-shadow-[0_0_5px_rgba(52,211,153,0.55)]' : ''}`} />
                </span>
                <span className="hidden sm:inline">{tab.label}</span>
                <span className="sm:hidden">{tab.shortLabel}</span>
                {tab.locked && <Lock className="h-3 w-3 shrink-0 text-slate-500" aria-label="Owner / Admin only" />}
                {count != null && count > 0 && (
                  <span
                    className={`grid min-w-4 place-items-center rounded-full px-1 text-[9px] font-bold tabular-nums ${
                      selected
                        ? 'bg-emerald-400 text-black'
                        : tab.key === 'alerts' || tab.key === 'review'
                          ? 'bg-amber-400 text-black'
                          : tab.key === 'reports'
                            ? 'bg-rose-500 text-white'
                            : 'bg-white/[0.08] text-slate-300'
                    }`}
                  >
                    {count > 99 ? '99+' : count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      {/* Right-edge fade hints that the rail scrolls on narrow screens. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-[#07080C] to-transparent lg:hidden"
      />
    </div>
  );
}
