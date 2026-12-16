'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  BellOff,
  BellRing,
  CheckCheck,
  ChevronRight,
  Flag,
  Globe,
  Loader2,
  ScrollText,
  Search,
  ShieldAlert,
  Trash2,
  Users,
  Wallet,
  Wrench,
} from '@/components/icons';
import type { AdminSummary } from '@/lib/admin';
import type { OwnerAlert } from '@/lib/alerts';
import { formatCents } from '@/lib/format';
import type { AdminSection } from './admin-tabs';
import { AdminAlertCard } from './admin-alert-card';
import { RelativeTime, RoleBadge } from './admin-ui';
import type { DrawerTarget } from './user-inspector-drawer';

type AlertFilter = 'all' | 'critical' | 'cashouts' | 'unread';

export function AdminOverviewTab({
  data,
  busy,
  canManageRoles,
  onNavigate,
  onOpenUser,
  onMarkRead,
  onClearAlerts,
  onRefreshStaff,
}: {
  data: AdminSummary;
  busy: string | null;
  canManageRoles: boolean;
  onNavigate: (section: AdminSection) => void;
  onOpenUser: (target: DrawerTarget) => void;
  onMarkRead: (ids?: number[]) => Promise<void>;
  onClearAlerts: () => Promise<void>;
  onRefreshStaff: () => Promise<void>;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<AlertFilter>('all');
  const [lookup, setLookup] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const stats = data.stats;
  const alerts = data.alerts;
  const criticalCount = alerts.filter((alert) => alert.severity === 'critical').length;
  const openReports = data.reports.filter((report) => report.status === 'open' || report.status === 'investigating').length;

  const visibleAlerts = useMemo(() => {
    if (filter === 'all') return alerts;
    if (filter === 'unread') return alerts.filter((alert) => !alert.readAt);
    if (filter === 'critical') return alerts.filter((alert) => alert.severity === 'critical');
    return alerts.filter((alert) => /cashout|payout|withdraw|payout_verification|payout_tracking/i.test(`${alert.kind} ${alert.title}`));
  }, [alerts, filter]);

  async function runLookup(event: React.FormEvent) {
    event.preventDefault();
    const q = lookup.trim();
    if (!q) return;
    setLookupBusy(true);
    setLookupError(null);
    try {
      // Direct links first, then a live database lookup.
      if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(q)) {
        onOpenUser({ userId: q });
        setLookup('');
        return;
      }
      const response = await fetch(`/api/admin/search?q=${encodeURIComponent(q)}`, { cache: 'no-store' });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setLookupError(json?.error ?? 'Lookup failed.');
        return;
      }
      const results = json as {
        users?: Array<{ id: string }>;
        withdrawals?: Array<{ id: string }>;
        ips?: Array<{ ip: string }>;
        tickets?: Array<{ id: string }>;
      };
      if (results.users?.length) {
        onOpenUser({ userId: results.users[0].id });
        setLookup('');
      } else if (results.withdrawals?.length) {
        router.push(`/dashboard/withdrawals/${results.withdrawals[0].id}`);
      } else if (results.ips?.length) {
        router.push(`/dashboard/admin/ip-bans?ip=${encodeURIComponent(results.ips[0].ip)}`);
      } else if (results.tickets?.length) {
        router.push(`/dashboard/support?ticket=${results.tickets[0].id}`);
      } else {
        setLookupError('Nothing matched that username, ID, IP or withdrawal.');
      }
    } catch {
      setLookupError('Network error during lookup.');
    } finally {
      setLookupBusy(false);
    }
  }

  return (
    <div className="space-y-4 sm:space-y-5">
      {/* KPI bento */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 sm:gap-4">
        <button
          type="button"
          onClick={() => onNavigate('users')}
          className="group rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5 text-left shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] transition hover:border-emerald-500/30 hover:bg-[#141821]"
        >
          <span className="flex items-center justify-between">
            <span className="label">Platform users</span>
            <Users className="h-4 w-4 text-emerald-300/80" />
          </span>
          <span className="num mt-2 block text-2xl font-semibold tabular-nums text-white">{stats.accounts}</span>
          <span className="mt-1 block text-[10px] text-slate-500 tabular-nums">
            {stats.signupsToday} new today · {stats.active} active
          </span>
        </button>

        <button
          type="button"
          onClick={() => router.push('/dashboard/withdrawals')}
          className="group rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5 text-left shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] transition hover:border-sky-400/30 hover:bg-[#141821]"
        >
          <span className="flex items-center justify-between">
            <span className="label">Payouts &amp; cashouts</span>
            <Wallet className="h-4 w-4 text-sky-300/80" />
          </span>
          <span className="num mt-2 block text-2xl font-semibold tabular-nums text-white">
            {formatCents(stats.totalPayoutsCents)}
          </span>
          <span className="mt-1 block text-[10px] text-slate-500 tabular-nums">
            {stats.completedWithdrawals} completed · {stats.pendingWithdrawals} pending
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate(canManageRoles ? 'alerts' : 'reports')}
          className="group rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5 text-left shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] transition hover:border-amber-500/30 hover:bg-[#141821]"
        >
          <span className="flex items-center justify-between">
            <span className="label">Active trust alerts</span>
            <BellRing className="h-4 w-4 text-amber-300/80" />
          </span>
          <span className="num mt-2 block text-2xl font-semibold tabular-nums text-amber-300">
            {data.alertCount.unread > 0 ? data.alertCount.unread : alerts.length}
          </span>
          <span className="mt-1 block text-[10px] text-slate-500 tabular-nums">
            {criticalCount} critical · {alerts.length} total
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('ip-bans')}
          className="group rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5 text-left shadow-[inset_0_1px_0_0_rgba(255,255,255,0.05)] transition hover:border-rose-500/30 hover:bg-[#141821]"
        >
          <span className="flex items-center justify-between">
            <span className="label">Security &amp; enforcement</span>
            <ShieldAlert className="h-4 w-4 text-rose-300/80" />
          </span>
          <span className="num mt-2 block text-2xl font-semibold tabular-nums text-white">{stats.ipBans}</span>
          <span className="mt-1 block text-[10px] text-slate-500 tabular-nums">
            IP bans · {openReports} fraud report{openReports === 1 ? '' : 's'}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left: live alert triage */}
        <div className="min-w-0 lg:col-span-8">
          <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E1117]">
            <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] px-3.5 py-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-amber-500/10 text-amber-300">
                <BellRing className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">Owner alerts</p>
                <p className="text-[10px] text-slate-500">Live triage feed · newest first</p>
              </div>
              {data.alertCount.unread > 0 && (
                <span className="pill border-amber-500/30 bg-amber-500/10 text-amber-300 tabular-nums">
                  {data.alertCount.unread} unread
                </span>
              )}
              <div className="ml-auto flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void onMarkRead()}
                  disabled={busy === 'alerts' || data.alertCount.unread === 0}
                  className="admin-action min-h-[40px] sm:min-h-[32px]"
                >
                  {busy === 'alerts' ? <Loader2 className="h-3 w-3 animate-spin" /> : <CheckCheck className="h-3 w-3" />}
                  Mark read
                </button>
                <button
                  type="button"
                  onClick={() => void onClearAlerts()}
                  disabled={busy === 'alerts' || alerts.length === 0}
                  className="admin-action admin-action-danger min-h-[40px] sm:min-h-[32px]"
                >
                  <Trash2 className="h-3 w-3" /> Clear
                </button>
                {canManageRoles && (
                  <button
                    type="button"
                    onClick={() => onNavigate('alerts')}
                    className="admin-action admin-action-mint min-h-[40px] sm:min-h-[32px]"
                  >
                    All alerts <ChevronRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>

            {canManageRoles && (
              <div className="flex flex-wrap items-center gap-1.5 border-b border-white/[0.06] bg-white/[0.012] px-3.5 py-2.5">
                {(
                  [
                    { key: 'all', label: 'All' },
                    { key: 'critical', label: 'Critical' },
                    { key: 'cashouts', label: 'Cashouts' },
                    { key: 'unread', label: 'Unread' },
                  ] as Array<{ key: AlertFilter; label: string }>
                ).map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setFilter(item.key)}
                    aria-pressed={filter === item.key}
                    className={`min-h-[36px] rounded-full border px-2.5 text-[10.5px] font-semibold transition ${
                      filter === item.key
                        ? 'border-amber-500/35 bg-amber-500/12 text-amber-300'
                        : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            {!canManageRoles ? (
              <div className="px-4 py-8 text-center">
                <p className="text-xs font-medium text-slate-300">Owner alerts are visible to owners only.</p>
                <p className="mt-1 text-[11px] text-slate-500">Use Fraud reports and IP bans to review activity.</p>
              </div>
            ) : alerts.length === 0 ? (
              <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
                <span className="grid h-10 w-10 place-items-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-slate-500">
                  <BellOff className="h-4 w-4" />
                </span>
                <p className="text-xs font-medium text-slate-300">No alerts yet</p>
                <p className="max-w-xs text-[11px] leading-relaxed text-slate-600">
                  Signups, cashout requests, payout failures and shared-network flags land here live.
                </p>
              </div>
            ) : visibleAlerts.length === 0 ? (
              <p className="px-4 py-8 text-center text-[11px] text-slate-500">No alerts match this filter.</p>
            ) : (
              <div className="space-y-2 p-2.5 sm:p-3">
                {visibleAlerts.slice(0, 8).map((alert) => (
                  <AdminAlertCard
                    key={alert.id}
                    alert={alert}
                    compact
                    busy={busy === 'alerts'}
                    onMarkRead={() => void onMarkRead([alert.id])}
                    onOpenDetails={() => onOpenUser(alert.accountId || alert.meta?.actorId || alert.meta?.targetId ? { alert, userId: alert.accountId || (typeof alert.meta?.actorId === 'string' ? alert.meta.actorId : typeof alert.meta?.targetId === 'string' ? alert.meta.targetId : null) } : { alert })}
                  />
                ))}
                {visibleAlerts.length > 8 && (
                  <button
                    type="button"
                    onClick={() => onNavigate('alerts')}
                    className="btn-ghost w-full min-h-[44px] justify-center text-xs"
                  >
                    Show all {visibleAlerts.length} alerts <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}
          </section>

          {/* Fraud overview quick strip */}
          <section className="mt-4 overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E1117]">
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-3.5 py-3">
              <p className="flex items-center gap-2 text-sm font-semibold text-white">
                <Flag className="h-4 w-4 text-rose-300" /> Fraud overview
              </p>
              <button
                type="button"
                onClick={() => onNavigate('reports')}
                className="text-[11px] font-semibold text-emerald-300 hover:text-emerald-200"
              >
                Open reports
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 p-3.5 sm:grid-cols-4">
              {[
                { label: 'Shared networks', value: data.reports.length, tone: 'text-rose-300' },
                { label: 'High risk', value: data.users.filter((user) => user.riskScore >= 30).length, tone: 'text-rose-300' },
                { label: 'VPN / proxy', value: data.users.filter((user) => user.vpnSuspected).length, tone: 'text-amber-300' },
                { label: 'Auto-holds 24h', value: stats.autoHolds24h, tone: 'text-violet-300' },
              ].map((item) => (
                <div key={item.label} className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-600">{item.label}</p>
                  <p className={`num mt-1 text-xl font-semibold tabular-nums ${item.tone}`}>{item.value}</p>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* Right column */}
        <div className="min-w-0 space-y-4 sm:space-y-5 lg:col-span-4">
          <section className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5">
            <p className="flex items-center gap-2 text-sm font-semibold text-white">
              <Search className="h-4 w-4 text-emerald-300" /> Instant forensics lookup
            </p>
            <form onSubmit={runLookup} className="mt-2.5">
              <input
                value={lookup}
                onChange={(event) => setLookup(event.target.value)}
                placeholder="Paste username, user ID, IP or withdrawal #ID…"
                className="input font-mono text-xs"
                aria-label="Forensics lookup"
              />
              <button
                type="submit"
                disabled={lookupBusy || !lookup.trim()}
                className="btn-primary mt-2 min-h-[44px] w-full justify-center text-xs"
              >
                {lookupBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
                Inspect
              </button>
              {lookupError && (
                <p className="mt-2 flex items-start gap-1.5 rounded-lg border border-rose-500/25 bg-rose-500/10 px-2.5 py-2 text-[10.5px] leading-relaxed text-rose-300">
                  <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {lookupError}
                </p>
              )}
            </form>
          </section>

          <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E1117]">
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.07] px-3.5 py-3">
              <p className="flex items-center gap-2 text-sm font-semibold text-white">
                <ScrollText className="h-4 w-4 text-slate-400" /> Recent mod log
              </p>
              <button
                type="button"
                onClick={() => onNavigate('audit')}
                className="text-[11px] font-semibold text-emerald-300 hover:text-emerald-200"
              >
                Full log →
              </button>
            </div>
            {data.audit.length === 0 ? (
              <p className="px-3.5 py-6 text-center text-[11px] text-slate-500">No moderation actions yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.05]">
                {data.audit.slice(0, 5).map((entry) => (
                  <div key={entry.id} className="flex items-center gap-2 px-3.5 py-2.5 text-[11px]">
                    <RoleBadge role={entry.adminRole} compact />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium text-slate-200">
                        {entry.action.replace(/_/g, ' ')}
                        {entry.target ? ` · ${entry.target}` : ''}
                      </p>
                      <p className="truncate text-[10px] text-slate-500">{entry.reason ?? entry.admin ?? 'system'}</p>
                    </div>
                    <RelativeTime iso={entry.createdAt} className="shrink-0 text-[10px] text-slate-600" />
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5">
            <p className="text-sm font-semibold text-white">System guardrails</p>
            <div className="mt-3 space-y-2">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-[11px]">
                <span className="flex items-center gap-2 text-slate-400">
                  <Wrench className="h-3.5 w-3.5" /> Maintenance mode
                </span>
                <span className={`pill ${data.maintenance.enabled ? 'border-amber-500/30 bg-amber-500/10 text-amber-300' : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'}`}>
                  {data.maintenance.enabled ? 'Active' : 'Live'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-[11px]">
                <span className="flex items-center gap-2 text-slate-400">
                  <Wallet className="h-3.5 w-3.5" /> Payout engine
                </span>
                <span className={`pill ${data.providers.demoPayouts ? 'border-amber-500/30 bg-amber-500/10 text-amber-300' : data.providers.payoutsConfigured ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300' : 'border-rose-500/30 bg-rose-500/10 text-rose-300'}`}>
                  {data.providers.demoPayouts ? 'Demo' : data.providers.payoutsConfigured ? 'Live' : 'Not configured'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-[11px]">
                <span className="flex items-center gap-2 text-slate-400">
                  <Globe className="h-3.5 w-3.5" /> Active IP bans
                </span>
                <span className="num font-semibold tabular-nums text-rose-300">{stats.ipBans}</span>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-2.5 text-[11px]">
                <span className="flex items-center gap-2 text-slate-400">
                  <Ban className="h-3.5 w-3.5" /> Blocked devices
                </span>
                <span className="num font-semibold tabular-nums text-slate-200">{stats.deviceBans}</span>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link href="/dashboard/admin/alerts" className="admin-action min-h-[40px]">Alerts</Link>
              <button type="button" onClick={() => onNavigate('ip-bans')} className="admin-action min-h-[40px]">IP bans</button>
              <button type="button" onClick={() => void onRefreshStaff()} className="admin-action min-h-[40px]">Sync data</button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
