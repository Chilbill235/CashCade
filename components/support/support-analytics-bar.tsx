'use client';

import { Activity, BarChart3, BellOff, BellRing, HelpCircle, Terminal } from '@/components/icons';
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
  const kpiClass =
    'press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-2.5 text-[10.5px] font-medium text-slate-300 transition hover:border-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]';

  return (
    <div className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-white/[0.08] bg-[#0B0D13] px-3 sm:px-4">
      <div className="no-scrollbar flex min-w-0 items-center gap-1.5 overflow-x-auto">
        <span
          role="status"
          aria-live="polite"
          className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[10px] font-bold uppercase tracking-[0.12em] tabular-nums ${
            live
              ? 'border-mint-400/30 bg-mint-400/10 text-mint-300'
              : 'border-amber-400/25 bg-amber-400/[0.07] text-amber-300'
          }`}
          title={live ? `Live stream: ${transport}` : `Fallback transport: ${transport}`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${live ? 'animate-pulse bg-mint-400' : 'bg-amber-400'}`} />
          <span className="hidden sm:inline">{live ? 'Live Desk' : transport === 'polling' ? 'Polling' : 'Offline'}</span>
          <span className="sm:hidden">{live ? 'Live' : transport === 'polling' ? 'Sync' : 'Off'}</span>
        </span>

        <button type="button" onClick={onOpenAnalytics} className={kpiClass} aria-label={`Open ticket analytics: ${counts.open} open`} title="Open ticket analytics">
          <Activity className="h-3.5 w-3.5 shrink-0 text-mint-300" />
          <span>Open</span>
          <span className="rounded bg-white/[0.06] px-1 tabular-nums text-white">{counts.open}</span>
        </button>
        <button type="button" onClick={onOpenAnalytics} className={kpiClass} aria-label={`Unassigned tickets: ${counts.unassigned}`} title="Unassigned tickets">
          <span>Unassigned</span>
          <span className="rounded bg-white/[0.06] px-1 tabular-nums text-white">{counts.unassigned}</span>
        </button>
        <button
          type="button"
          onClick={onOpenAnalytics}
          className={`${kpiClass} hidden sm:inline-flex`}
          aria-label="Open analytics: median first response time"
          title="Median first response time"
        >
          <BarChart3 className="h-3.5 w-3.5 shrink-0 text-sky-300" />
          <span>Avg FRT</span>
          <span className="tabular-nums text-white">
            {analytics ? formatDurationMinutes(analytics.medianFirstResponseMinutes) : '—'}
          </span>
        </button>
        <button
          type="button"
          onClick={onOpenAnalytics}
          className={`${kpiClass} hidden sm:inline-flex`}
          aria-label="Open analytics: average customer satisfaction"
          title="Average customer satisfaction"
        >
          <span>CSAT</span>
          <span className="tabular-nums text-white">
            {analytics?.avgCsat != null ? `${analytics.avgCsat.toFixed(1)}★` : '—'}
          </span>
        </button>
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={onToggleSound}
          className="press grid h-10 w-10 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-slate-300 transition hover:border-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
          aria-label={soundEnabled ? 'Mute sound alerts' : 'Enable sound alerts'}
          aria-pressed={soundEnabled}
          title={soundEnabled ? 'Sound alerts on' : 'Sound alerts off'}
        >
          {soundEnabled ? <BellRing className="h-4 w-4 text-mint-300" /> : <BellOff className="h-4 w-4 text-slate-500" />}
        </button>
        <button
          type="button"
          onClick={onOpenMacros}
          className="press inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-2.5 text-[10.5px] font-medium text-slate-300 transition hover:border-mint-400/30 hover:text-mint-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
        >
          <Terminal className="h-3.5 w-3.5" />
          <span>Macros</span>
        </button>
        <button
          type="button"
          onClick={onOpenShortcuts}
          className="press grid h-10 w-10 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.03] text-slate-300 transition hover:border-white/20 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/80 focus-visible:ring-offset-2 focus-visible:ring-offset-[#06090b]"
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts"
        >
          <HelpCircle className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
