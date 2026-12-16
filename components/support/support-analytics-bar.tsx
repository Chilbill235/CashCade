'use client';

import { Activity, BarChart3, BellOff, BellRing, Command, HelpCircle, Terminal } from '@/components/icons';
import { formatDurationMinutes } from '@/lib/support-format';
import type { SupportAnalytics, SupportQueueCounts } from '@/lib/support-types';

export function SupportAnalyticsBar({
  counts,
  analytics,
  connected,
  transport,
  soundEnabled,
  onToggleSound,
  onOpenMacros,
  onOpenAnalytics,
  onOpenShortcuts,
}: {
  counts: SupportQueueCounts;
  analytics: SupportAnalytics | null;
  connected: boolean;
  transport: 'sse' | 'polling' | 'offline';
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenMacros: () => void;
  onOpenAnalytics: () => void;
  onOpenShortcuts: () => void;
}) {
  const live = connected;
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] bg-[#0B0D13] px-3 py-2 sm:px-4">
      <span
        className={`inline-flex min-h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[10.5px] font-bold uppercase tracking-[0.12em] ${
          live
            ? 'border-mint-400/30 bg-mint-400/10 text-mint-300'
            : 'border-amber-400/25 bg-amber-400/[0.07] text-amber-300'
        }`}
        title={live ? `Live stream: ${transport}` : `Fallback transport: ${transport}`}
      >
        <span className={`h-1.5 w-1.5 rounded-full ${live ? 'animate-pulse bg-mint-400' : 'bg-amber-400'}`} />
        {live ? 'Live Desk' : transport === 'polling' ? 'Polling' : 'Offline'}
      </span>

      <button
        type="button"
        onClick={onOpenAnalytics}
        className="press inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 text-[11px] text-slate-300 transition hover:border-white/15 hover:text-white"
      >
        <Activity className="h-3.5 w-3.5 text-mint-300" />
        <span className="tabular-nums">Open ({counts.open})</span>
      </button>
      <button
        type="button"
        onClick={onOpenAnalytics}
        className="press inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 text-[11px] text-slate-300 transition hover:border-white/15 hover:text-white"
      >
        <span className="tabular-nums">Unassigned ({counts.unassigned})</span>
      </button>
      <button
        type="button"
        onClick={onOpenAnalytics}
        className="press hidden min-h-8 items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 text-[11px] text-slate-300 transition hover:border-white/15 hover:text-white sm:inline-flex"
      >
        <BarChart3 className="h-3.5 w-3.5 text-sky-300" />
        <span className="tabular-nums">
          Avg Response: {analytics ? formatDurationMinutes(analytics.medianFirstResponseMinutes) : '—'}
        </span>
      </button>
      <button
        type="button"
        onClick={onOpenAnalytics}
        className="press inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 text-[11px] text-slate-300 transition hover:border-white/15 hover:text-white"
      >
        <span className="tabular-nums">
          CSAT: {analytics?.avgCsat != null ? `${analytics.avgCsat.toFixed(1)}★` : '—'}
        </span>
      </button>

      <div className="ml-auto flex items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleSound}
          className="press grid h-9 w-9 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.03] text-slate-300 transition hover:border-white/15 hover:text-white"
          aria-label={soundEnabled ? 'Mute sound alerts' : 'Enable sound alerts'}
          title={soundEnabled ? 'Sound alerts on' : 'Sound alerts off'}
        >
          {soundEnabled ? <BellRing className="h-4 w-4 text-mint-300" /> : <BellOff className="h-4 w-4 text-slate-500" />}
        </button>
        <button
          type="button"
          onClick={onOpenMacros}
          className="press inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 text-[11px] font-medium text-slate-300 transition hover:border-mint-400/30 hover:text-mint-300"
        >
          <Terminal className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Manage Macros</span>
          <span className="sm:hidden">Macros</span>
        </button>
        <button
          type="button"
          onClick={onOpenShortcuts}
          className="press grid h-9 w-9 place-items-center rounded-lg border border-white/[0.07] bg-white/[0.03] text-slate-300 transition hover:border-white/15 hover:text-white"
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts"
        >
          <HelpCircle className="h-4 w-4" />
        </button>
      </div>
      <span className="hidden items-center gap-1 text-[10px] text-slate-600 lg:inline-flex">
        <Command className="h-3 w-3" /> K search · Alt+R reply · Alt+N note · Alt+E resolve
      </span>
    </div>
  );
}
