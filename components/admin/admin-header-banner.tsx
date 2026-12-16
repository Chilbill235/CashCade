'use client';

import Link from 'next/link';
import { Check, Clock, Crown, Loader2, RefreshCw, ShieldCheck, Wrench } from '@/components/icons';
import { RelativeTime } from './admin-ui';

export function AdminHeaderBanner({
  role,
  maintenanceEnabled,
  maintenanceEndsAt,
  refreshing,
  lastRefreshedAt,
  autoRefresh,
  onRefresh,
  onToggleAutoRefresh,
  onOpenMaintenance,
}: {
  role: string;
  maintenanceEnabled: boolean;
  maintenanceEndsAt: string | null;
  refreshing: boolean;
  lastRefreshedAt: string;
  autoRefresh: boolean;
  onRefresh: () => void;
  onToggleAutoRefresh: () => void;
  onOpenMaintenance: () => void;
}) {
  const isMod = role === 'mod';
  const ConsoleIcon = isMod ? ShieldCheck : Crown;
  return (
    <header className="relative isolate overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E1117] px-3.5 py-3 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] sm:px-4">
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent to-transparent ${isMod ? 'via-emerald-400/40' : 'via-amber-400/40'}`}
      />
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <span
          className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl border ${
            isMod
              ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-300'
              : 'border-amber-500/25 bg-amber-500/10 text-amber-300'
          }`}
        >
          <ConsoleIcon className="h-4.5 w-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <p
            className={`flex flex-wrap items-center gap-x-1.5 text-[10px] font-semibold uppercase tracking-[0.15em] ${
              isMod ? 'text-emerald-300/85' : 'text-amber-300/85'
            }`}
          >
            <span className={`h-1 w-1 rounded-full ${isMod ? 'bg-emerald-400' : 'bg-amber-400'}`} aria-hidden="true" />
            {isMod ? 'Mod Console' : 'Owner Console'}
            <span className="text-slate-600">·</span>
            <span className="text-slate-400">Trust &amp; safety</span>
          </p>
          <h1 className="h-display mt-0.5 text-lg font-semibold leading-tight text-white sm:text-xl">
            Trust &amp; safety
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex min-h-[32px] items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/[0.08] px-2.5 text-[10px] font-semibold text-emerald-300">
            <span className="live-dot h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Live Sync
          </span>
          <span className="hidden items-center gap-1.5 text-[10px] text-slate-500 sm:inline-flex">
            <Clock className="h-3 w-3" />
            <RelativeTime iso={lastRefreshedAt} className="tabular-nums" />
          </span>
          <button
            type="button"
            onClick={onToggleAutoRefresh}
            aria-pressed={autoRefresh}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-2.5 text-[10px] font-semibold transition ${
              autoRefresh
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-white/[0.08] bg-white/[0.02] text-slate-400 hover:text-white'
            }`}
            title="Toggle automatic refresh every 10 seconds"
          >
            {autoRefresh ? <Check className="h-3 w-3" /> : null}
            Auto · 10s
          </button>
          <button
            type="button"
            onClick={onRefresh}
            disabled={refreshing}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-white/[0.09] bg-white/[0.03] px-2.5 text-[10px] font-semibold text-slate-200 transition hover:border-white/20 hover:text-white disabled:opacity-60"
          >
            <RefreshCw className={`h-3 w-3 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={onOpenMaintenance}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-2.5 text-[10px] font-semibold transition ${
              maintenanceEnabled
                ? 'border-amber-500/35 bg-amber-500/12 text-amber-300'
                : 'border-white/[0.08] bg-white/[0.02] text-slate-400 hover:text-white'
            }`}
            title={maintenanceEndsAt ? `Ends ${maintenanceEndsAt}` : 'Open maintenance controls'}
          >
            <Wrench className="h-3 w-3" />
            {maintenanceEnabled ? 'Maintenance ON' : 'Site live'}
          </button>
        </div>
      </div>
    </header>
  );
}

export function AdminConsoleLoading() {
  return (
    <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
      <Loader2 className="h-4 w-4 animate-spin" /> Loading console…
    </div>
  );
}

export function AdminMaintenanceLink() {
  return (
    <Link href="/dashboard/admin/maintenance" className="text-[11px] font-semibold text-emerald-300 hover:text-emerald-200">
      Open controls
    </Link>
  );
}
