'use client';

import { useMemo, useState } from 'react';
import {
  BellOff,
  BellRing,
  CheckCheck,
  Loader2,
  Search,
  Trash2,
  X,
} from '@/components/icons';
import type { AdminSummary } from '@/lib/admin';
import type { OwnerAlert } from '@/lib/alerts';
import { AdminAlertCard } from './admin-alert-card';
import type { DrawerTarget } from './user-inspector-drawer';

type AlertFilter = 'all' | 'unread' | 'critical' | 'cashouts' | 'failed' | 'security';

function matchesCategory(alert: OwnerAlert, filter: AlertFilter): boolean {
  if (filter === 'all') return true;
  if (filter === 'unread') return !alert.readAt;
  if (filter === 'critical') return alert.severity === 'critical';
  const text = `${alert.kind} ${alert.title} ${alert.body} ${typeof alert.meta?.action === 'string' ? alert.meta.action : ''}`.toLowerCase();
  if (filter === 'cashouts') return /cashout|payout_verification|payout_tracking|withdraw/.test(text) && !/fail/.test(text);
  if (filter === 'failed') return /fail|error|verification|tracking failed|verificationerror/.test(text);
  return /vpn|fraud|ip|ban|security|login|device|shared.network/.test(text);
}

function targetForAlert(alert: OwnerAlert): DrawerTarget {
  const actorId = typeof alert.meta?.actorId === 'string' ? alert.meta.actorId : null;
  const targetId = typeof alert.meta?.targetId === 'string' ? alert.meta.targetId : null;
  const userId = alert.accountId ?? actorId ?? targetId ?? null;
  return userId ? { alert, userId } : { alert };
}

export function AdminAlertsTab({
  data,
  busy,
  onMarkRead,
  onClearAlerts,
  onOpenUser,
}: {
  data: AdminSummary;
  busy: string | null;
  onMarkRead: (ids?: number[]) => Promise<void>;
  onClearAlerts: (ids?: number[]) => Promise<void>;
  onOpenUser: (target: DrawerTarget) => void;
}) {
  const [filter, setFilter] = useState<AlertFilter>('all');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const alerts = data.alerts;
  const counts = useMemo(() => {
    const out: Record<AlertFilter, number> = { all: alerts.length, unread: 0, critical: 0, cashouts: 0, failed: 0, security: 0 };
    for (const alert of alerts) {
      if (!alert.readAt) out.unread += 1;
      if (alert.severity === 'critical') out.critical += 1;
      if (matchesCategory(alert, 'cashouts')) out.cashouts += 1;
      if (matchesCategory(alert, 'failed')) out.failed += 1;
      if (matchesCategory(alert, 'security')) out.security += 1;
    }
    return out;
  }, [alerts]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return alerts.filter((alert) => {
      if (!matchesCategory(alert, filter)) return false;
      if (!needle) return true;
      const meta = alert.meta ?? {};
      const haystack = [
        alert.title,
        alert.body,
        alert.kind,
        typeof meta.actor === 'string' ? meta.actor : '',
        typeof meta.reason === 'string' ? meta.reason : '',
        typeof meta.currency === 'string' ? meta.currency : '',
        typeof meta.network === 'string' ? meta.network : '',
        typeof meta.ip === 'string' ? meta.ip : '',
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [alerts, filter, search]);

  const visibleIds = visible.map((alert) => alert.id);
  const selectedVisible = visibleIds.filter((id) => selected.has(id));

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function bulkRead() {
    if (!selectedVisible.length) return;
    await onMarkRead(selectedVisible);
    setSelected(new Set());
  }

  async function bulkDismiss() {
    if (!selectedVisible.length) return;
    if (!window.confirm(`Archive ${selectedVisible.length} selected alert${selectedVisible.length === 1 ? '' : 's'}?`)) return;
    await onClearAlerts(selectedVisible);
    setSelected(new Set());
  }

  const FILTERS: Array<{ key: AlertFilter; label: string }> = [
    { key: 'all', label: 'All' },
    { key: 'unread', label: 'Unread only' },
    { key: 'critical', label: 'Critical' },
    { key: 'cashouts', label: 'Cashout requests' },
    { key: 'failed', label: 'Payout failures' },
    { key: 'security', label: 'Security' },
  ];

  return (
    <div className="space-y-3">
      <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E1117]">
        <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] px-3.5 py-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-amber-500/10 text-amber-300">
            <BellRing className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">Alert management &amp; forensics</p>
            <p className="text-[10px] text-slate-500 tabular-nums">
              {data.alertCount.unread} unread · {data.alertCount.total} total · live feed
            </p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void onMarkRead()}
              disabled={busy === 'alerts' || data.alertCount.unread === 0}
              className="admin-action min-h-[40px] sm:min-h-[32px]"
            >
              {busy === 'alerts' ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCheck className="h-3 w-3" />}
              Mark all read
            </button>
            <button
              type="button"
              onClick={() => {
                if (!window.confirm('Clear the whole owner alert feed?')) return;
                void onClearAlerts();
              }}
              disabled={busy === 'alerts' || alerts.length === 0}
              className="admin-action admin-action-danger min-h-[40px] sm:min-h-[32px]"
            >
              <Trash2 className="h-3 w-3" /> Clear all
            </button>
          </div>
        </div>

        <div className="border-b border-white/[0.06] bg-white/[0.012] px-3.5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Filter alerts by user, reason, asset, or IP…"
              className="input !pl-9 text-xs"
              aria-label="Search alerts"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:text-white"
                aria-label="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
            {FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                aria-pressed={filter === item.key}
                className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-2.5 text-[10.5px] font-semibold transition ${
                  filter === item.key
                    ? 'border-amber-500/35 bg-amber-500/12 text-amber-300'
                    : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-white'
                }`}
              >
                {item.label}
                <span className="rounded-full bg-white/[0.06] px-1.5 py-px text-[9px] tabular-nums">{counts[item.key]}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => setSelected(selectedVisible.length === visibleIds.length ? new Set() : new Set(visibleIds))}
              disabled={visibleIds.length === 0}
              className="ml-auto min-h-[38px] rounded-full border border-white/[0.07] px-2.5 text-[10px] font-semibold text-slate-400 transition hover:text-white disabled:opacity-40"
            >
              {selectedVisible.length === visibleIds.length && visibleIds.length > 0 ? 'Clear selection' : 'Select all'}
            </button>
          </div>
        </div>

        {alerts.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-slate-500">
              <BellOff className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-medium text-white">No owner alerts yet</p>
            <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
              The feed is live. Signups, cashout requests, failed payouts and shared-network flags show up here without a reload.
            </p>
          </div>
        ) : visible.length === 0 ? (
          <p className="px-4 py-10 text-center text-xs text-slate-500">No alerts match these filters.</p>
        ) : (
          <div className="space-y-2 p-2.5 sm:p-3">
            {visible.map((alert) => (
              <AdminAlertCard
                key={alert.id}
                alert={alert}
                selectable
                selected={selected.has(alert.id)}
                onToggleSelect={() => toggle(alert.id)}
                busy={busy === 'alerts'}
                onMarkRead={() => void onMarkRead([alert.id])}
                onOpenDetails={() => onOpenUser(targetForAlert(alert))}
              />
            ))}
          </div>
        )}
      </section>

      {selectedVisible.length > 0 && (
        <div className="sticky bottom-3 z-20 mx-auto flex w-full max-w-xl flex-wrap items-center gap-2 rounded-2xl border border-emerald-500/25 bg-[#0B0E14] px-3.5 py-3 shadow-[0_20px_50px_-20px_rgba(0,0,0,1)]">
          <span className="text-[11px] font-semibold text-white tabular-nums">
            {selectedVisible.length} selected
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={() => void bulkRead()} className="admin-action admin-action-mint min-h-[44px]">
              <CheckCheck className="h-3.5 w-3.5" /> Mark selected read
            </button>
            <button type="button" onClick={() => void bulkDismiss()} className="admin-action admin-action-danger min-h-[44px]">
              <Trash2 className="h-3.5 w-3.5" /> Dismiss selected
            </button>
            <button type="button" onClick={() => setSelected(new Set())} className="admin-action min-h-[44px]" aria-label="Clear selection">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
