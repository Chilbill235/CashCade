'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  BellOff,
  BellRing,
  Check,
  CheckCheck,
  Crown,
  Flag,
  KeyRound,
  Laptop,
  Loader2,
  Megaphone,
  RefreshCw,
  ScrollText,
  Search,
  ShieldHalf,
  Snowflake,
  Trash2,
  UserCheck,
  UserX,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { formatCents } from '@/lib/format';
import { LiveTime } from '@/components/ui/live-time';
import type { AdminDeviceBan, AdminIpBan, AdminSummary, AdminUser, FraudGroup } from '@/lib/admin';
import type { OwnerAlert } from '@/lib/alerts';
import { PayoutAuthBanner } from './payout-auth-banner';

export type AdminSection = 'overview' | 'alerts' | 'users' | 'reports' | 'ip-bans' | 'audit';

const TABS: Array<{ key: AdminSection; href: string; label: string; icon: typeof ShieldHalf; ownerOnly?: boolean }> = [
  { key: 'overview', href: '/dashboard/admin', label: 'Overview', icon: ShieldHalf },
  { key: 'alerts', href: '/dashboard/admin/alerts', label: 'Alerts', icon: BellRing, ownerOnly: true },
  { key: 'users', href: '/dashboard/admin/users', label: 'Users', icon: Users },
  { key: 'reports', href: '/dashboard/admin/reports', label: 'Fraud reports', icon: Flag },
  { key: 'ip-bans', href: '/dashboard/admin/ip-bans', label: 'IP bans', icon: Ban },
  { key: 'audit', href: '/dashboard/admin/audit', label: 'Mod log', icon: ScrollText },
];

type Dialog =
  | { kind: 'ban' | 'freeze' | 'credit' | 'role' | 'ban_device'; user: AdminUser }
  | { kind: 'ban_ip'; ip: string };

/** Quick picks for a temporary restriction; blank means permanent. */
const BAN_DURATIONS: Array<{ label: string; hours: number }> = [
  { label: 'Permanent', hours: 0 },
  { label: '24h', hours: 24 },
  { label: '7 days', hours: 24 * 7 },
  { label: '30 days', hours: 24 * 30 },
];

const SEVERITY_TONE: Record<string, string> = {
  info: 'bg-sky-400 text-sky-300',
  success: 'bg-mint-400 text-mint-300',
  warning: 'bg-gold text-gold',
  critical: 'bg-coral text-coral',
};

/** Icon chip per alert severity, so a row is scannable before it is read. */
const SEVERITY_CHIP: Record<string, string> = {
  info: 'border-sky-400/25 bg-sky-400/10 text-sky-300',
  success: 'border-mint-400/25 bg-mint-400/10 text-mint-300',
  warning: 'border-gold/25 bg-gold/10 text-gold',
  critical: 'border-coral/30 bg-coral/10 text-coral',
};

function alertIcon(kind: string) {
  if (/payout|cashout|withdraw|money|balance/.test(kind)) return Wallet;
  if (/signup|account|user|join/.test(kind)) return UserCheck;
  if (/ip|fraud|network|report/.test(kind)) return Flag;
  if (/ban|device|block/.test(kind)) return Ban;
  if (/mod|role|owner/.test(kind)) return ShieldHalf;
  return BellRing;
}

const STATUS_TONE: Record<string, string> = {
  active: 'border-mint-400/25 bg-mint-400/10 text-mint-300',
  frozen: 'border-sky-400/25 bg-sky-400/10 text-sky-300',
  banned: 'border-coral/30 bg-coral/10 text-coral',
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span className={`pill ${STATUS_TONE[status] ?? 'border-white/10 bg-white/[0.04] text-slate-300'}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
      {status}
    </span>
  );
}

function fmtDate(value: string | null) {
  if (!value) return '—';
  return new Date(value).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function AdMonetization({
  series,
  enabled,
  breaksToday,
  rewardsTodayCents,
  rewards7dCents,
  earners7d,
  revenuePerBreakCents,
  estRevenue7dCents,
  net7dCents,
  netTodayCents,
  onToggle,
  onRevenueChange,
  busy,
  canManage,
}: {
  series: Array<{ date: string; breaks: number; rewardsCents: number; netCents: number }>;
  enabled: boolean;
  breaksToday: number;
  rewardsTodayCents: number;
  rewards7dCents: number;
  earners7d: number;
  revenuePerBreakCents: number;
  estRevenue7dCents: number;
  net7dCents: number;
  netTodayCents: number;
  onToggle: () => void;
  onRevenueChange: (cents: number) => void;
  busy: boolean;
  canManage: boolean;
}) {
  const [draftRevenue, setDraftRevenue] = useState(String(revenuePerBreakCents));
  useEffect(() => setDraftRevenue(String(revenuePerBreakCents)), [revenuePerBreakCents]);
  const peak = Math.max(1, ...series.map((day) => day.rewardsCents));
  const weekBreaks = series.reduce((sum, day) => sum + day.breaks, 0);
  const losing = net7dCents < 0;
  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
        <div>
          <p className="flex items-center gap-2 text-sm font-semibold text-white">
            <Megaphone className="h-4 w-4 text-gold" /> Ad monetization
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Rewards paid for sponsored breaks · {weekBreaks} breaks · {earners7d} earners in 7 days
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={onToggle}
            disabled={busy}
            className={`btn-sm justify-center ${enabled ? 'btn-ghost text-coral' : 'btn-primary'}`}
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : enabled ? (
              <X className="h-3.5 w-3.5" />
            ) : (
              <CheckCheck className="h-3.5 w-3.5" />
            )}
            {enabled ? 'Pause breaks' : 'Resume breaks'}
          </button>
        )}
      </div>
      <div className="px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
          <span
            className={`pill ${
              enabled ? 'border-mint-400/25 bg-mint-400/10 text-mint-300' : 'border-coral/30 bg-coral/10 text-coral'
            }`}
          >
            <span className="h-1.5 w-1.5 rounded-full bg-current" />
            {enabled ? 'Live' : 'Paused site-wide'}
          </span>
          <span>
            Today <span className="text-slate-300">{formatCents(rewardsTodayCents)}</span> rewards · {breaksToday} breaks · net{' '}
            <span className={netTodayCents >= 0 ? 'text-mint-300' : 'text-coral'}>{formatCents(netTodayCents)}</span>
          </span>
          <span>
            7-day <span className="text-slate-300">{formatCents(rewards7dCents)}</span> rewards · est.{' '}
            <span className="text-slate-300">{formatCents(estRevenue7dCents)}</span> ads · net{' '}
            <span className={net7dCents >= 0 ? 'text-mint-300' : 'text-coral'}>{formatCents(net7dCents)}</span>
          </span>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
          <label className="flex items-center gap-1.5">
            Ad revenue per break
            <input
              type="number"
              min={0}
              max={10000}
              step={1}
              value={draftRevenue}
              disabled={!canManage || busy}
              onChange={(event) => setDraftRevenue(event.target.value)}
              onBlur={() => {
                const next = Math.max(0, Math.round(Number(draftRevenue) || 0));
                if (next !== revenuePerBreakCents) onRevenueChange(next);
                else setDraftRevenue(String(revenuePerBreakCents));
              }}
              aria-label="Ad revenue per break in cents"
              inputMode="numeric"
              className="input w-16 px-2 py-1 text-xs"
            />
            <span className="text-slate-600">¢</span>
          </label>
          <span className="text-slate-600">from your ad dashboard</span>
          {losing && (
            <span className="pill border-coral/30 bg-coral/10 text-coral">Paying more than earned per break</span>
          )}
        </div>
        {series.length === 0 ? (
          <p className="mt-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-3 py-4 text-center text-[11px] text-slate-500">
            No sponsored breaks recorded in the last seven days.
          </p>
        ) : (
          <div className="mt-3 flex items-end gap-1 sm:gap-1.5">
            {series.map((day) => (
              <div
                key={day.date}
                className="flex min-w-0 flex-1 flex-col items-center gap-1"
                title={`${day.date}: ${day.breaks} breaks · ${formatCents(day.rewardsCents)} rewards · net ${formatCents(day.netCents)}`}
              >
                <div className="flex h-16 w-full items-end">
                  <div
                    className="w-full rounded-t bg-gradient-to-t from-gold/25 to-gold/80"
                    style={{ height: `${Math.max(3, Math.round((day.rewardsCents / peak) * 100))}%` }}
                  />
                </div>
                <span className="whitespace-nowrap text-[8px] tabular-nums text-slate-500 sm:text-[9px]">
                  {day.date.slice(5)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Stat({ label, value, hint, tone = 'text-white' }: { label: string; value: string; hint?: string; tone?: string }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-white/[0.07] bg-gradient-to-br from-white/[0.05] to-white/[0.015] p-3.5 transition duration-300 hover:-translate-y-0.5 hover:border-white/[0.16] active:translate-y-0 sm:p-4">
      {/* Soft corner light instead of a border glow: it reads as depth on a
          phone without adding another painted shadow layer. */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-8 -top-8 h-20 w-20 rounded-full bg-white/[0.04] blur-2xl transition group-hover:bg-white/[0.07]"
      />
      <p className="label relative leading-tight">{label}</p>
      <p className={`num relative mt-2 text-2xl font-semibold leading-none tracking-tight ${tone}`}>{value}</p>
      {hint && <p className="relative mt-2 line-clamp-2 text-[10px] leading-snug text-slate-600">{hint}</p>}
    </div>
  );
}

export function AdminConsole({
  initial,
  section,
  canManageRoles,
}: {
  initial: AdminSummary;
  section: AdminSection;
  canManageRoles: boolean;
}) {
  const router = useRouter();
  const [data, setData] = useState<AdminSummary>(initial);
  const [query, setQuery] = useState(initial.search);
  const [userFilter, setUserFilter] = useState<'all' | 'active' | 'banned' | 'frozen'>('all');
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [reason, setReason] = useState('');
  const [banHours, setBanHours] = useState('');
  const [amount, setAmount] = useState('');
  const [role, setRole] = useState<'user' | 'mod'>('mod');
  const [newIp, setNewIp] = useState('');
  const [ipReason, setIpReason] = useState('');
  const [ipHours, setIpHours] = useState('');
  const [ipField, setIpField] = useState('');
  const [newDevice, setNewDevice] = useState('');
  const [deviceReason, setDeviceReason] = useState('');
  const [deviceHours, setDeviceHours] = useState('');

  const stats = data.stats;
  const tabs = canManageRoles ? TABS : TABS.filter((tab) => !tab.ownerOnly);
  const filteredUsers =
    userFilter === 'all' ? data.users : data.users.filter((user) => user.status === userFilter);
  const userCounts = {
    all: data.users.length,
    active: data.users.filter((user) => user.status === 'active').length,
    banned: data.users.filter((user) => user.status === 'banned').length,
    frozen: data.users.filter((user) => user.status === 'frozen').length,
  };

  // The owner alert feed updates instantly over the live event stream, with a
  // slow poll as a fallback for a dropped connection.
  useEffect(() => {
    if (!canManageRoles) return;
    let active = true;
    const load = () => {
      fetch('/api/admin/alerts', { cache: 'no-store' })
        .then((response) => (response.ok ? response.json() : null))
        .then((json) => {
          if (active && json?.alerts) {
            setData((prev) => ({
              ...prev,
              alerts: json.alerts as OwnerAlert[],
              alertCount: json.alertCount ?? prev.alertCount,
            }));
          }
        })
        .catch(() => undefined);
    };
    const onOwnerAlert = () => load();
    window.addEventListener('cashcade:owner-alert', onOwnerAlert);
    // Another moderator's ban/freeze/role change arrives on this account's
    // stream, so the user list updates without a page reload.
    window.addEventListener('cashcade:admin-refresh', onOwnerAlert);
    const timer = setInterval(load, 45_000);
    return () => {
      active = false;
      window.removeEventListener('cashcade:owner-alert', onOwnerAlert);
      window.removeEventListener('cashcade:admin-refresh', onOwnerAlert);
      clearInterval(timer);
    };
  }, [canManageRoles]);

  async function markAlertsRead(ids?: number[]) {
    setBusy('alerts');
    setError(null);
    try {
      const response = await fetch('/api/admin/alerts', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(ids?.length ? { ids } : {}),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json?.error ?? 'Could not update alerts.');
        return;
      }
      setData((prev) => ({
        ...prev,
        alerts: (json.alerts as OwnerAlert[]) ?? prev.alerts,
        alertCount: json.alertCount ?? { unread: 0, total: prev.alertCount.total },
      }));
      setNotice(ids?.length ? 'Alert cleared.' : 'All owner alerts marked read.');
    } catch {
      setError('Network error — alerts were not updated.');
    } finally {
      setBusy(null);
    }
  }

  async function clearAlerts() {
    setBusy('alerts');
    setError(null);
    try {
      const response = await fetch('/api/admin/alerts', { method: 'DELETE' });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json?.error ?? 'Could not clear alerts.');
        return;
      }
      setData((prev) => ({ ...prev, alerts: [], alertCount: { unread: 0, total: 0 } }));
      setNotice('Owner alerts cleared.');
    } catch {
      setError('Network error — alerts were not cleared.');
    } finally {
      setBusy(null);
    }
  }

  async function toggleAds() {
    const next = !data.stats.adsEnabled;
    setBusy('ads');
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/admin/ads', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ enabled: next }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json?.error ?? 'Could not change the sponsored-break switch.');
        return;
      }
      // Update in place so the switch flips immediately; router.refresh() does
      // not re-run the state initialiser in this client component.
      setData((prev) => ({ ...prev, stats: { ...prev.stats, adsEnabled: next } }));
              setNotice(next ? 'Ads resumed site-wide.' : 'Ads paused site-wide.');
      router.refresh();
    } catch {
      setError('Network error — the switch was not changed.');
    } finally {
      setBusy(null);
    }
  }

  async function setRevenuePerBreak(cents: number) {
    setBusy('ads');
    setError(null);
    try {
      const response = await fetch('/api/admin/ads', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ revenuePerBreakCents: cents }),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json?.error ?? 'Could not save the revenue estimate.');
        return;
      }
      // Recompute the derived numbers locally so the panel updates without a
      // reload (a refresh would not re-run this component's initial state).
      setData((prev) => {
        const s = prev.stats;
        const estToday = Math.round(s.adBreaksToday * cents);
        const est7d = Math.round(s.adBreaks7d * cents);
        return {
          ...prev,
          stats: {
            ...s,
            adRevenuePerBreakCents: cents,
            adEstRevenueTodayCents: estToday,
            adEstRevenue7dCents: est7d,
            adNetTodayCents: estToday - s.adRewardsTodayCents,
            adNet7dCents: est7d - s.adRewards7dCents,
            adSeries: s.adSeries.map((day) => ({ ...day, netCents: Math.round(day.breaks * cents) - day.rewardsCents })),
          },
        };
      });
      setNotice('Revenue estimate saved.');
      router.refresh();
    } catch {
      setError('Network error — the estimate was not saved.');
    } finally {
      setBusy(null);
    }
  }

  async function run(body: Record<string, unknown>, successText: string) {
    setBusy(String(body.action) + String(body.accountId ?? body.ip ?? body.deviceId ?? ''));
    setError(null);
    setNotice(null);
    try {
      const response = await fetch('/api/admin/actions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(json?.error ?? 'That action failed.');
        return false;
      }
      if (json?.summary) setData(json.summary as AdminSummary);
      setNotice(successText);
      router.refresh();
      return true;
    } catch {
      setError('Network error — nothing was changed.');
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function search(event: React.FormEvent) {
    event.preventDefault();
    setSearching(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/summary?q=${encodeURIComponent(query)}`);
      const json = await response.json();
      if (response.ok) setData(json as AdminSummary);
      else setError(json?.error ?? 'Search failed.');
    } catch {
      setError('Search failed.');
    } finally {
      setSearching(false);
    }
  }

  function openDialog(next: Dialog) {
    setDialog(next);
    setError(null);
    setNotice(null);
    if (next.kind === 'ban_ip') {
      setIpField(next.ip);
      setIpReason('');
      setIpHours('');
    } else if (next.kind === 'ban_device') {
      setDeviceReason(`Device used by ${next.user.username}`);
      setBanHours('');
      setDeviceHours('');
    } else {
      setReason(next.user.statusReason ?? '');
      setBanHours('');
      setAmount('');
      setRole(next.user.role === 'mod' ? 'mod' : 'user');
    }
  }

  // The dialog is a real modal: Escape closes it and the page behind it does
  // not scroll, which it previously did while a reason was being typed.
  useEffect(() => {
    if (!dialog) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) setDialog(null);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [busy, dialog]);

  // Confirmations clear themselves; errors stay a little longer because they
  // usually need a second look. Both can still be dismissed by hand.
  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 5000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (!error || dialog) return;
    const timer = window.setTimeout(() => setError(null), 9000);
    return () => window.clearTimeout(timer);
  }, [error, dialog]);

  async function submitDialog() {
    if (!dialog) return;
    let ok = false;
    if (dialog.kind === 'ban' || dialog.kind === 'freeze') {
      const hours = banHours ? Math.max(0, Number.parseInt(banHours, 10) || 0) : 0;
      ok = await run(
        { action: dialog.kind, accountId: dialog.user.id, reason, hours },
        `${dialog.user.username} ${dialog.kind === 'ban' ? 'banned' : 'frozen'}${hours ? ` for ${hours >= 24 ? `${Math.round(hours / 24)} day${hours >= 48 ? 's' : ''}` : `${hours}h`}` : ''}.`,
      );
    } else if (dialog.kind === 'credit') {
      const cents = Math.round(Number.parseFloat(amount) * 100);
      if (!Number.isFinite(cents) || cents === 0) {
        setError('Enter a dollar amount (use a minus sign to deduct).');
        return;
      }
      ok = await run(
        { action: 'credit', accountId: dialog.user.id, amountCents: cents, reason },
        `${formatCents(Math.abs(cents))} ${cents > 0 ? 'credited to' : 'deducted from'} ${dialog.user.username}.`,
      );
    } else if (dialog.kind === 'role') {
      ok = await run(
        { action: 'set_role', accountId: dialog.user.id, role },
        `${dialog.user.username} is now ${role}.`,
      );
    } else if (dialog.kind === 'ban_ip') {
      const hours = ipHours ? Number.parseInt(ipHours, 10) : 0;
      ok = await run(
        { action: 'ban_ip', ip: ipField, reason: ipReason, hours: Number.isFinite(hours) ? hours : 0 },
        `${ipField} blocked.`,
      );
    } else if (dialog.kind === 'ban_device') {
      const hours = banHours ? Math.max(0, Number.parseInt(banHours, 10) || 0) : 0;
      ok = await run(
        {
          action: 'ban_device',
          deviceId: dialog.user.deviceId ?? '',
          fingerprint: dialog.user.fingerprint ?? undefined,
          reason: deviceReason,
          hours,
        },
        `Device for ${dialog.user.username} blocked and signed out.`,
      );
    }
    if (ok) setDialog(null);
  }

  const busyFor = (key: string) => busy === key;

  function refreshConsole() {
    setRefreshing(true);
    router.refresh();
    window.setTimeout(() => setRefreshing(false), 900);
  }

  return (
    <div className="space-y-4">
      <header className="relative overflow-hidden rounded-3xl border border-gold/20 bg-gradient-to-br from-gold/[0.10] via-ink-900/30 to-plum-500/[0.10] p-4 animate-rise sm:p-5">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -right-12 -top-20 h-48 w-48 rounded-full bg-gold/[0.12] blur-3xl"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 left-1/3 h-40 w-40 rounded-full bg-plum-500/[0.16] blur-3xl"
        />
        <div className="relative flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-gold/25 bg-gold/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-gold">
              <Crown className="h-3 w-3" /> Owner console
            </span>
            <h1 className="h-display mt-2.5 text-2xl font-semibold sm:text-3xl">Trust &amp; safety</h1>
            <p className="mt-1 max-w-xl text-[13px] leading-relaxed text-slate-400">
              Accounts, offer fraud, IP bans and balance tools. Every action is written to the mod log.
            </p>
          </div>
          <button
            type="button"
            onClick={refreshConsole}
            disabled={refreshing}
            className="press inline-flex min-h-9 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.05] px-3 text-[11px] font-semibold text-slate-200 backdrop-blur-sm transition hover:border-white/25 hover:bg-white/[0.08] sm:text-xs"
            aria-label="Refresh console data"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Refreshing' : 'Refresh'}
          </button>
        </div>
      </header>

      {/* Swipeable segmented control: one row on a phone instead of six pills
          wrapping onto three lines. */}
      <div className="-mx-4 overflow-x-auto px-4 no-scrollbar sm:mx-0 sm:px-0">
        <div
          className="flex w-max gap-1.5 rounded-2xl border border-white/[0.06] bg-ink-900/60 p-1 backdrop-blur-sm"
          role="tablist"
          aria-label="Owner console sections"
        >
          {tabs.map((tab) => {
            const active = section === tab.key;
            return (
              <Link
                key={tab.key}
                href={tab.href}
                role="tab"
                aria-selected={active}
                className={`press relative flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-[11.5px] font-semibold transition-all duration-200 ${
                  active
                    ? 'bg-gold/15 text-gold shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_10px_30px_-16px_rgba(250,204,21,0.75)] ring-1 ring-inset ring-gold/35'
                    : 'text-slate-400 hover:bg-white/[0.05] hover:text-white'
                }`}
              >
                <tab.icon className={`h-3.5 w-3.5 transition ${active ? 'text-gold' : 'text-slate-500'}`} />
                {tab.label}
                {tab.key === 'alerts' && data.alertCount.unread > 0 && (
                  <span className="grid min-w-4 place-items-center rounded-full bg-gold px-1 text-[9px] font-bold text-ink-950">
                    {data.alertCount.unread > 99 ? '99+' : data.alertCount.unread}
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      </div>

      {/* Compact flash bars: one line of text with a tinted icon, so a
          confirmation no longer takes a third of a phone screen. They dismiss
          themselves; the X is only there for impatience. */}
      {error && !dialog && (
        <div
          role="alert"
          className="flex animate-rise items-center gap-2.5 rounded-2xl border border-coral/30 bg-gradient-to-r from-coral/[0.14] to-coral/[0.03] px-3 py-2.5"
        >
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-coral/15 text-coral">
            <AlertTriangle className="h-3.5 w-3.5" />
          </span>
          <p className="min-w-0 flex-1 break-words text-[12.5px] leading-relaxed text-coral">{error}</p>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="press grid h-7 w-7 shrink-0 place-items-center rounded-lg text-coral/60 transition hover:bg-coral/10 hover:text-coral"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {notice && (
        <div
          role="status"
          className="flex animate-rise items-center gap-2.5 rounded-2xl border border-mint-400/25 bg-gradient-to-r from-mint-400/[0.14] to-mint-400/[0.03] px-3 py-2.5"
        >
          <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-mint-400/15 text-mint-300">
            <Check className="h-3.5 w-3.5" />
          </span>
          <p className="min-w-0 flex-1 break-words text-[12.5px] leading-relaxed text-mint-100">{notice}</p>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss confirmation"
            className="press grid h-7 w-7 shrink-0 place-items-center rounded-lg text-mint-300/60 transition hover:bg-mint-400/10 hover:text-mint-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {canManageRoles && <PayoutAuthBanner />}

      {section === 'overview' && (
        <div className="space-y-4">
          {canManageRoles && (
            <div className="card overflow-hidden">
              <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.06] px-4 py-3.5">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-gold/10 text-gold">
                  <BellRing className="h-4 w-4" />
                </span>
                <p className="text-sm font-semibold text-white">Owner alerts</p>
                {data.alertCount.unread > 0 ? (
                  <span className="pill border-gold/30 bg-gold/10 text-gold">{data.alertCount.unread} new</span>
                ) : (
                  <span className="pill border-white/10 bg-white/[0.04] text-slate-500">all read</span>
                )}
                <div className="ml-auto flex items-center gap-3">
                  {data.alertCount.unread > 0 && (
                    <button
                      type="button"
                      onClick={() => void markAlertsRead()}
                      disabled={busy === 'alerts'}
                      className="text-[11px] font-semibold text-slate-400 transition hover:text-white"
                    >
                      Mark all read
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => void clearAlerts()}
                    disabled={busy === 'alerts' || data.alerts.length === 0}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 transition hover:text-coral disabled:opacity-40"
                  >
                    <Trash2 className="h-3 w-3" /> Clear
                  </button>
                  <Link href="/dashboard/admin/alerts" className="text-[11px] font-semibold text-mint-300 hover:text-mint-200">
                    All alerts
                  </Link>
                </div>
              </div>
              {data.alerts.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                  <span className="grid h-10 w-10 place-items-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-slate-500">
                    <BellOff className="h-4 w-4" />
                  </span>
                  <p className="text-xs font-medium text-slate-300">No alerts yet</p>
                  <p className="max-w-xs text-[11px] leading-relaxed text-slate-600">
                    Signups, cashout requests, payout failures and shared-network flags land here.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-white/[0.05]">
                  {data.alerts.slice(0, 4).map((alert) => (
                    <AlertRow key={alert.id} alert={alert} />
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-3">
            <Stat label="Accounts" value={String(stats.accounts)} hint={`${stats.active} active`} />
            <Stat label="Paid today" value={formatCents(stats.paidTodayCents)} hint={`${stats.offersToday} offers`} />
            <Stat
              label="Ad rewards"
              value={formatCents(stats.adRewardsTodayCents)}
              hint={`${stats.adBreaksToday} breaks today · ${formatCents(stats.adRewards7dCents)} / 7d · ${stats.adAccounts7d} earners`}
              tone="text-gold"
            />
            <Stat label="Banned" value={String(stats.banned)} hint={`${stats.frozen} frozen`} tone="text-coral" />
            <Stat label="IP bans" value={String(stats.ipBans)} hint={`${stats.deviceBans} devices blocked · ${stats.offerEvents24h} events / 24h`} tone="text-gold" />
            <Stat label="Signups today" value={String(stats.signupsToday)} />
            <Stat label="Float" value={formatCents(stats.balanceTotalCents)} hint="unpaid balances" tone="text-mint-300" />
            <Stat label="Payouts queued" value={String(stats.pendingWithdrawals)} />
            <Stat label="Owners" value={String(stats.owners)} hint="full access" tone="text-gold" />
          </div>

          <AdMonetization
            series={stats.adSeries ?? []}
            enabled={stats.adsEnabled}
            breaksToday={stats.adBreaksToday}
            rewardsTodayCents={stats.adRewardsTodayCents}
            rewards7dCents={stats.adRewards7dCents}
            earners7d={stats.adAccounts7d}
            revenuePerBreakCents={stats.adRevenuePerBreakCents}
            estRevenue7dCents={stats.adEstRevenue7dCents}
            net7dCents={stats.adNet7dCents}
            netTodayCents={stats.adNetTodayCents}
            onToggle={toggleAds}
            onRevenueChange={(cents) => void setRevenuePerBreak(cents)}
            busy={busy === 'ads'}
            canManage={canManageRoles}
          />

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
              <p className="flex items-center gap-2 text-sm font-semibold text-white">
                <Flag className="h-4 w-4 text-coral" /> Shared-network alerts
              </p>
              <Link href="/dashboard/admin/reports" className="text-[11px] font-semibold text-mint-300 hover:text-mint-200">
                All reports
              </Link>
            </div>
            {data.reports.length === 0 ? (
              <p className="px-4 py-6 text-sm text-slate-500">
                No network is completing offers across multiple accounts yet.
              </p>
            ) : (
              <div className="divide-y divide-white/[0.05]">
                {data.reports.slice(0, 4).map((report) => (
                  <div key={report.ip} className="flex flex-wrap items-center gap-2 px-4 py-3">
                    <code className="break-all font-mono text-xs text-slate-300">{report.ip}</code>
                    <span className="pill border-coral/25 bg-coral/10 text-coral">{report.accounts} accounts</span>
                    <span className="text-[11px] text-slate-500">{report.events} events · {fmtDate(report.lastSeen)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card overflow-hidden">
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
              <p className="flex items-center gap-2 text-sm font-semibold text-white">
                <ScrollText className="h-4 w-4 text-slate-400" /> Recent mod actions
              </p>
              <Link href="/dashboard/admin/audit" className="text-[11px] font-semibold text-mint-300 hover:text-mint-200">
                Full log
              </Link>
            </div>
            {data.audit.length === 0 ? (
              <p className="px-4 py-6 text-sm text-slate-500">Nothing yet. Moderation actions will appear here.</p>
            ) : (
              <div className="divide-y divide-white/[0.05]">
                {data.audit.slice(0, 5).map((entry) => (
                  <div key={entry.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-xs">
                    <span className="font-mono text-[10px] uppercase tracking-wide text-gold">{entry.action.replace(/_/g, ' ')}</span>
                    <span className="text-slate-400">{entry.target ?? '—'}</span>
                    {entry.reason && <span className="min-w-0 truncate text-slate-600">· {entry.reason}</span>}
                    <span className="ml-auto text-[10px] text-slate-600">{fmtDate(entry.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'alerts' && canManageRoles && (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-white/[0.06] px-4 py-4">
            <div className="flex min-w-0 items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-gold/10 text-gold">
                <BellRing className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">Owner alerts</p>
                <p className="mt-0.5 max-w-lg text-[11px] leading-relaxed text-slate-500">
                  Signups, cashout requests, payout failures, shared-network flags and moderator actions — live, newest
                  first.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="pill border-gold/25 bg-gold/10 text-gold">
                {data.alertCount.unread} unread
              </span>
              <span className="pill border-white/10 bg-white/[0.04] text-slate-400">
                {data.alertCount.total} total
              </span>
              <button
                type="button"
                onClick={() => void markAlertsRead()}
                disabled={busy === 'alerts' || data.alertCount.unread === 0}
                className="btn-ghost btn-sm"
              >
                {busy === 'alerts' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <CheckCheck className="h-3.5 w-3.5" />}
                Mark all read
              </button>
              <button
                type="button"
                onClick={() => void clearAlerts()}
                disabled={busy === 'alerts' || data.alerts.length === 0}
                className="btn-ghost btn-sm text-coral/80 hover:text-coral"
              >
                <Trash2 className="h-3.5 w-3.5" /> Clear all
              </button>
            </div>
          </div>

          {data.alerts.length === 0 ? (
            <div className="px-5 py-14 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-slate-500">
                <BellOff className="h-5 w-5" />
              </span>
              <p className="mt-3 text-sm font-medium text-white">No owner alerts yet</p>
              <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">
                Every new signup, cashout request, failed payout and cross-account IP flag will appear here
                automatically.
              </p>
              <Link href="/dashboard/admin" className="btn-ghost btn-sm mt-4">
                Back to overview
              </Link>
            </div>
          ) : (
            <div className="divide-y divide-white/[0.05]">
              {data.alerts.map((alert) => (
                <AlertRow key={alert.id} alert={alert} showKind onRead={() => void markAlertsRead([alert.id])} />
              ))}
            </div>
          )}
        </div>
      )}

      {section === 'users' && (
        <div className="space-y-3">
          <form onSubmit={search} className="flex gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="input pl-10"
                placeholder="Search email, username or account id"
                aria-label="Search accounts"
              />
            </div>
            <button type="submit" className="btn-ghost btn-sm shrink-0" disabled={searching}>
              {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Search'}
            </button>
          </form>

          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] px-4 py-3">
              <p className="text-sm font-semibold text-white">
                {filteredUsers.length} of {data.users.length} account{data.users.length === 1 ? '' : 's'}
              </p>
              <div className="flex flex-wrap items-center gap-1">
                {(['all', 'active', 'frozen', 'banned'] as const).map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setUserFilter(option)}
                    aria-pressed={userFilter === option}
                    className={`rounded-full border px-2.5 py-1 text-[10px] font-semibold capitalize transition ${
                      userFilter === option
                        ? 'border-mint-400/40 bg-mint-400/10 text-mint-300'
                        : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:text-white'
                    }`}
                  >
                    {option} {userCounts[option]}
                  </button>
                ))}
              </div>
            </div>
            {filteredUsers.length === 0 ? (
              <p className="px-4 py-8 text-sm text-slate-500">
                {data.users.length === 0
                  ? 'No accounts match that search.'
                  : `No ${userFilter} accounts in this search.`}
              </p>
            ) : (
              <div className="divide-y divide-white/[0.05]">
                {filteredUsers.map((user) => (
                  <div key={user.id} className="px-4 py-4">
                    <div className="flex flex-wrap items-start gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-plum-500/20 font-display text-sm font-semibold text-plum-200">
                        {user.username.slice(0, 1).toUpperCase()}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="max-w-full truncate text-sm font-semibold text-white">{user.username}</p>
                          <StatusBadge status={user.status} />
                          {user.status !== 'active' && user.statusUntil && (
                            <span className="pill border-white/10 bg-white/[0.04] text-slate-400">
                              until {fmtDate(user.statusUntil)}
                            </span>
                          )}
                          {user.role !== 'user' && (
                            <span className="pill border-gold/30 bg-gold/10 text-gold">
                              {user.role === 'owner' && <Crown className="h-2.5 w-2.5" />}
                              {user.role}
                            </span>
                          )}
                        </div>
                        <p className="truncate text-[11px] text-slate-500">{user.email}</p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          {formatCents(user.balanceCents)} balance · {user.offersCompleted} offers · {user.sessions} sessions ·{' '}
                          {formatCents(user.lifetimeEarnedCents)} lifetime
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] text-slate-600">
                          <span>joined {fmtDate(user.createdAt)}</span>
                          <span>last login {fmtDate(user.lastLoginAt)}</span>
                          {user.lastIp && <span className="break-all font-mono">IP {user.lastIp}</span>}
                          {user.devices > 0 && (
                            <span className="break-all font-mono" title={user.fingerprint ?? undefined}>
                              device {user.deviceId?.slice(0, 8)} · fp {user.fingerprint?.slice(0, 10)} · {user.devices}
                            </span>
                          )}
                          {user.vpnSuspected && (
                            <span className="pill border-coral/30 bg-coral/10 text-coral">VPN / proxy</span>
                          )}
                        </div>
                        {user.statusReason && (
                          <p className="mt-1 break-words text-[11px] text-coral/80">Reason: {user.statusReason}</p>
                        )}
                      </div>

                      <div className="flex w-full flex-nowrap items-stretch gap-1 sm:w-auto sm:flex-wrap sm:justify-end sm:gap-1.5">
                        {user.role === 'owner' ? (
                          <span className="pill border-gold/25 bg-gold/10 text-gold">
                            <Crown className="h-3 w-3" /> Owner protected
                          </span>
                        ) : (
                          <>
                            {user.status === 'banned' ? (
                              <button
                                type="button"
                                className="admin-action text-mint-300"
                                disabled={busyFor(`unban${user.id}`)}
                                onClick={() => run({ action: 'unban', accountId: user.id }, `${user.username} restored.`)}
                              >
                                {busyFor(`unban${user.id}`) ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserCheck className="h-3 w-3" />}
                                Unban
                              </button>
                            ) : (
                              <>
                                <button type="button" className="admin-action" onClick={() => openDialog({ kind: 'ban', user })}>
                                  <Ban className="h-3 w-3" /> Ban
                                </button>
                                {user.status === 'frozen' ? (
                                  <button
                                    type="button"
                                    className="admin-action text-mint-300"
                                    disabled={busyFor(`unfreeze${user.id}`)}
                                    onClick={() => run({ action: 'unfreeze', accountId: user.id }, `${user.username} unfrozen.`)}
                                  >
                                    {busyFor(`unfreeze${user.id}`) ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserCheck className="h-3 w-3" />}
                                    Unfreeze
                                  </button>
                                ) : (
                                  <button type="button" className="admin-action" onClick={() => openDialog({ kind: 'freeze', user })}>
                                    <Snowflake className="h-3 w-3" /> Freeze
                                  </button>
                                )}
                              </>
                            )}
                            <button type="button" className="admin-action" onClick={() => openDialog({ kind: 'credit', user })}>
                              <Wallet className="h-3 w-3" /> Adjust
                            </button>
                            {canManageRoles && (
                              <button type="button" className="admin-action" onClick={() => openDialog({ kind: 'role', user })}>
                                <Crown className="h-3 w-3" /> Role
                              </button>
                            )}
                            {canManageRoles && user.deviceId && (
                              <button
                                type="button"
                                className="admin-action text-coral"
                                title={`Block device ${user.deviceId}`}
                                aria-label={`Block the device used by ${user.username}`}
                                // A one-click hardware block is too easy to fire by
                                // mistake; the dialog shows which device it is.
                                onClick={() => openDialog({ kind: 'ban_device', user })}
                              >
                                <Laptop className="h-3 w-3" />
                                Device
                              </button>
                            )}
                            <button
                              type="button"
                              className="admin-action"
                              title="Revoke all sessions"
                              aria-label={`Revoke sessions for ${user.username}`}
                              disabled={busyFor(`revoke_sessions${user.id}`)}
                              onClick={() => run({ action: 'revoke_sessions', accountId: user.id }, `Signed ${user.username} out everywhere.`)}
                            >
                              {busyFor(`revoke_sessions${user.id}`) ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <KeyRound className="h-3 w-3" />
                              )}
                              Sessions
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {section === 'reports' && (
        <div className="space-y-3">
          <p className="text-sm text-slate-500">
            One network completing offers for several accounts. Shared IPs can be legitimate (family, campus, VPN exit), so review before banning.
          </p>
          {data.reports.length === 0 ? (
            <div className="card px-4 py-10 text-center text-sm text-slate-500">
              No shared-network offer activity in the last 30 days.
            </div>
          ) : (
            data.reports.map((report) => <ReportCard key={report.ip} report={report} onBanIp={() => openDialog({ kind: 'ban_ip', ip: report.ip })} onBanUser={(user) => openDialog({ kind: 'ban', user })} busy={busy} />)
          )}
        </div>
      )}

      {section === 'ip-bans' && (
        <div className="space-y-3">
          <form
            className="card space-y-2.5 p-4"
            onSubmit={(event) => {
              event.preventDefault();
              void run(
                {
                  action: 'ban_ip',
                  ip: newIp,
                  reason: ipReason,
                  hours: ipHours ? Number.parseInt(ipHours, 10) : 0,
                },
                `${newIp} blocked.`,
              ).then((ok) => {
                if (ok) {
                  setNewIp('');
                  setIpReason('');
                  setIpHours('');
                }
              });
            }}
          >
            <p className="text-sm font-semibold text-white">Block a network</p>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                value={newIp}
                onChange={(event) => setNewIp(event.target.value)}
                className="input font-mono text-xs"
                placeholder="203.0.113.7 or IPv6"
                aria-label="IP address to ban"
                required
              />
              <input
                value={ipReason}
                onChange={(event) => setIpReason(event.target.value)}
                className="input text-xs"
                placeholder="Reason (shown in logs)"
                aria-label="Ban reason"
                maxLength={200}
              />
              <input
                value={ipHours}
                onChange={(event) => setIpHours(event.target.value.replace(/[^0-9]/g, ''))}
                className="input text-xs sm:max-w-[12rem]"
                placeholder="Hours (blank = permanent)"
                aria-label="Ban duration in hours"
                inputMode="numeric"
              />
              <button type="submit" className="btn-ghost justify-center text-xs text-coral" disabled={!newIp}>
                <Ban className="h-3.5 w-3.5" /> Block IP
              </button>
            </div>
            <p className="text-[10px] leading-relaxed text-slate-600">
              Blocked networks cannot sign in, sign up, start offers or cash out. Existing sessions stay readable but lose every earning route.
            </p>
          </form>

          <div className="card overflow-hidden">
            <p className="border-b border-white/[0.06] px-4 py-3 text-sm font-semibold text-white">
              Active bans ({data.ipBans.length})
            </p>
            {data.ipBans.length === 0 ? (
              <p className="px-4 py-6 text-sm text-slate-500">No IP bans.</p>
            ) : (
              <div className="divide-y divide-white/[0.05]">
                {data.ipBans.map((ban) => (
                  <IpBanRow key={ban.ip} ban={ban} busy={busyFor(`unban_ip${ban.ip}`)} onRemove={() => run({ action: 'unban_ip', ip: ban.ip }, `${ban.ip} unblocked.`)} />
                ))}
              </div>
            )}
          </div>

          {canManageRoles && (
            <>
              <form
                className="card space-y-2.5 p-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  void run(
                    {
                      action: 'ban_device',
                      deviceId: newDevice,
                      reason: deviceReason,
                      hours: deviceHours ? Number.parseInt(deviceHours, 10) : 0,
                    },
                    `${newDevice.slice(0, 12)}… blocked.`,
                  ).then((ok) => {
                    if (ok) {
                      setNewDevice('');
                      setDeviceReason('');
                      setDeviceHours('');
                    }
                  });
                }}
              >
                <p className="flex items-center gap-1.5 text-sm font-semibold text-white">
                  <Laptop className="h-4 w-4 text-coral" /> Block a device
                </p>
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    value={newDevice}
                    onChange={(event) => setNewDevice(event.target.value.trim())}
                    className="input font-mono text-xs"
                    placeholder="Device id, e.g. d_1a2b3c4d5e6f"
                    aria-label="Device id to block"
                    required
                  />
                  <input
                    value={deviceReason}
                    onChange={(event) => setDeviceReason(event.target.value)}
                    className="input text-xs"
                    placeholder="Reason (shown in logs)"
                    aria-label="Device ban reason"
                    maxLength={200}
                  />
                  <input
                    value={deviceHours}
                    onChange={(event) => setDeviceHours(event.target.value.replace(/[^0-9]/g, ''))}
                    className="input text-xs sm:max-w-[12rem]"
                    placeholder="Hours (blank = permanent)"
                    aria-label="Device ban duration in hours"
                    inputMode="numeric"
                  />
                  <button type="submit" className="btn-ghost justify-center text-xs text-coral" disabled={!newDevice}>
                    <Laptop className="h-3.5 w-3.5" /> Block device
                  </button>
                </div>
                <p className="text-[10px] leading-relaxed text-slate-600">
                  Device bans are owner-only, survive sign-out and follow the browser fingerprint when one is stored. Use the Device button on an account to block its known hardware.
                </p>
              </form>

              <div className="card overflow-hidden">
                <p className="border-b border-white/[0.06] px-4 py-3 text-sm font-semibold text-white">
                  Blocked devices ({data.deviceBans.length})
                </p>
                {data.deviceBans.length === 0 ? (
                  <p className="px-4 py-6 text-sm text-slate-500">No device bans.</p>
                ) : (
                  <div className="divide-y divide-white/[0.05]">
                    {data.deviceBans.map((ban) => (
                      <DeviceBanRow
                        key={ban.deviceId}
                        ban={ban}
                        busy={busyFor(`unban_device${ban.deviceId}`)}
                        onRemove={() => run({ action: 'unban_device', deviceId: ban.deviceId }, 'Device unblocked.')}
                      />
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      )}

      {section === 'audit' && (
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="card overflow-hidden">
            <p className="border-b border-white/[0.06] px-4 py-3 text-sm font-semibold text-white">Mod actions</p>
            {data.audit.length === 0 ? (
              <p className="px-4 py-6 text-sm text-slate-500">No actions yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.05]">
                {data.audit.map((entry) => (
                  <div key={entry.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="pill border-gold/30 bg-gold/10 text-gold">{entry.action.replace(/_/g, ' ')}</span>
                      <span className="text-[11px] text-slate-500">{entry.admin ?? 'system'} → {entry.target ?? '—'}</span>
                      <span className="ml-auto text-[10px] text-slate-600">{fmtDate(entry.createdAt)}</span>
                    </div>
                    {entry.reason && <p className="mt-1 break-words text-xs text-slate-400">{entry.reason}</p>}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card overflow-hidden">
            <p className="border-b border-white/[0.06] px-4 py-3 text-sm font-semibold text-white">Audit signals</p>
            {data.signals.length === 0 ? (
              <p className="px-4 py-6 text-sm text-slate-500">No signals yet.</p>
            ) : (
              <div className="divide-y divide-white/[0.05]">
                {data.signals.map((signal) => (
                  <div key={signal.id} className="flex flex-wrap items-center gap-2 px-4 py-2.5 text-xs">
                    <span className="font-mono text-[10px] text-slate-400">{signal.action}</span>
                    <span className="text-slate-500">{signal.account ?? 'guest'}</span>
                    {signal.ip && <code className="break-all font-mono text-[10px] text-slate-600">{signal.ip}</code>}
                    <span className="ml-auto text-[10px] text-slate-600">{fmtDate(signal.createdAt)}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {dialog && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-label="Moderation action">
          <button type="button" className="absolute inset-0 bg-ink-950/80 backdrop-blur-sm" onClick={() => setDialog(null)} aria-label="Cancel" />
          <div className="relative max-h-[min(92dvh,46rem)] w-full max-w-md overflow-y-auto rounded-t-3xl border border-white/10 bg-ink-900 p-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-[0_30px_80px_-20px_rgba(0,0,0,0.95)] sm:rounded-2xl sm:pb-5">
            <div className="flex items-start gap-3">
              <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${dialog.kind === 'ban' || dialog.kind === 'ban_ip' || dialog.kind === 'ban_device' ? 'bg-coral/15 text-coral' : dialog.kind === 'freeze' ? 'bg-sky-400/15 text-sky-300' : 'bg-gold/15 text-gold'}`}>
                {dialog.kind === 'ban' ? <Ban className="h-4 w-4" /> : dialog.kind === 'freeze' ? <Snowflake className="h-4 w-4" /> : dialog.kind === 'credit' ? <Wallet className="h-4 w-4" /> : dialog.kind === 'role' ? <Crown className="h-4 w-4" /> : dialog.kind === 'ban_device' ? <Laptop className="h-4 w-4" /> : <Ban className="h-4 w-4" />}
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-white">
                  {dialog.kind === 'ban' && `Ban ${dialog.user.username}`}
                  {dialog.kind === 'freeze' && `Freeze ${dialog.user.username}`}
                  {dialog.kind === 'credit' && `Balance adjustment · ${dialog.user.username}`}
                  {dialog.kind === 'role' && `Role · ${dialog.user.username}`}
                  {dialog.kind === 'ban_ip' && 'Block network'}
                  {dialog.kind === 'ban_device' && `Block device · ${dialog.user.username}`}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  {dialog.kind === 'ban' && 'Blocks sign-in, offers and cashouts, signs them out everywhere, and shows your reason on their suspended page.'}
                  {dialog.kind === 'freeze' && 'Keeps them signed in but disables offers and payouts. A temporary freeze lifts itself when it expires.'}
                  {dialog.kind === 'credit' && `Current balance ${formatCents(dialog.user.balanceCents)}. Negative values deduct.`}
                  {dialog.kind === 'role' && 'Only owners can change roles, and only between user and mod. Owner accounts are locked.'}
                  {dialog.kind === 'ban_ip' && 'Applies to sign-in, signup, offers and cashouts from this address.'}
                  {dialog.kind === 'ban_device' &&
                    'Signs this browser out now, blocks it from signing in or creating accounts, and drops its push subscription.'}
                </p>
              </div>
              <button type="button" onClick={() => setDialog(null)} className="ml-auto grid h-9 w-9 shrink-0 place-items-center rounded-xl text-slate-400 transition hover:bg-white/[0.06] hover:text-white" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-2.5">
              {dialog.kind === 'role' ? (
                <div className="grid grid-cols-2 gap-1.5">
                  {(['user', 'mod'] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setRole(option)}
                      className={`rounded-xl border px-2 py-2 text-xs font-semibold capitalize transition ${role === option ? 'border-gold/50 bg-gold/10 text-gold' : 'border-white/10 bg-white/[0.02] text-slate-400'}`}
                    >
                      {option}
                    </button>
                  ))}
                </div>
              ) : dialog.kind === 'ban_ip' ? (
                <>
                  <input value={ipField} onChange={(event) => setIpField(event.target.value)} className="input font-mono text-xs" aria-label="IP address" placeholder="203.0.113.7" />
                  <input value={ipReason} onChange={(event) => setIpReason(event.target.value)} className="input text-xs" aria-label="Reason" placeholder="Reason (optional)" maxLength={200} />
                  <input
                    value={ipHours}
                    onChange={(event) => setIpHours(event.target.value.replace(/[^0-9]/g, ''))}
                    className="input text-xs"
                    aria-label="Hours"
                    placeholder="Hours (blank = permanent)"
                    inputMode="numeric"
                  />
                </>
              ) : dialog.kind === 'ban_device' ? (
                <>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2.5">
                    <p className="label">Device id</p>
                    <code className="mt-1 block break-all font-mono text-[11px] text-white">{dialog.user.deviceId}</code>
                    {dialog.user.fingerprint && (
                      <p className="mt-1 break-all font-mono text-[10px] text-slate-500">fp {dialog.user.fingerprint}</p>
                    )}
                    <p className="mt-1.5 text-[10px] text-slate-500">
                      {dialog.user.devices > 0 ? `${dialog.user.devices} device profile${dialog.user.devices === 1 ? '' : 's'} on this account` : ''}
                    </p>
                  </div>
                  <input
                    value={deviceReason}
                    onChange={(event) => setDeviceReason(event.target.value)}
                    className="input text-xs"
                    aria-label="Device ban reason"
                    placeholder="Reason (shown in the mod log)"
                    maxLength={200}
                  />
                  <DurationPicker value={banHours} onChange={setBanHours} />
                </>
              ) : (
                <>
                  {dialog.kind === 'credit' && (
                    <input
                      value={amount}
                      onChange={(event) => setAmount(event.target.value.replace(/[^0-9.-]/g, ''))}
                      className="input text-sm"
                      placeholder="Amount in USD, e.g. 5 or -2.50"
                      aria-label="Amount in dollars"
                      inputMode="decimal"
                    />
                  )}
                  <textarea
                    value={reason}
                    onChange={(event) => setReason(event.target.value)}
                    className="input min-h-[72px] text-sm"
                    placeholder={
                      dialog.kind === 'credit'
                        ? 'Reason (required, shown to the user)'
                        : dialog.kind === 'freeze'
                          ? 'Reason (shown on the frozen banner and status page)'
                          : 'Reason (shown on the banned page)'
                    }
                    aria-label="Reason"
                    maxLength={300}
                  />
                  {(dialog.kind === 'ban' || dialog.kind === 'freeze') && (
                    <DurationPicker value={banHours} onChange={setBanHours} />
                  )}
                </>
              )}
            </div>

            {error && (
              <div role="alert" className="mt-3 flex items-start gap-2 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2.5 text-[11px] leading-relaxed text-coral">
                <X className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span className="min-w-0 break-words">{error}</span>
              </div>
            )}

            <div className="mt-4 flex gap-2">
              <button type="button" onClick={() => setDialog(null)} className="btn-ghost flex-1 justify-center py-2.5">
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void submitDialog()}
                disabled={Boolean(busy)}
                className={`flex-1 justify-center py-2.5 ${dialog.kind === 'credit' ? 'btn-primary' : dialog.kind === 'ban' || dialog.kind === 'ban_ip' || dialog.kind === 'ban_device' ? 'btn bg-coral text-ink-950 hover:bg-coral/90' : 'btn-violet'}`}
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : dialog.kind === 'ban' ? (
                  'Ban account'
                ) : dialog.kind === 'freeze' ? (
                  'Freeze account'
                ) : dialog.kind === 'ban_ip' ? (
                  'Block network'
                ) : dialog.kind === 'ban_device' ? (
                  'Block device'
                ) : dialog.kind === 'credit' ? (
                  'Apply adjustment'
                ) : (
                  'Save role'
                )}
              </button>
            </div>
            <p className="mt-2 text-center text-[10px] text-slate-600">Logged with your account id, time and IP.</p>
          </div>
        </div>
      )}
    </div>
  );
}

function AlertRow({
  alert,
  showKind = false,
  onRead,
}: {
  alert: OwnerAlert;
  showKind?: boolean;
  onRead?: () => void;
}) {
  const unread = !alert.readAt;
  const Icon = alertIcon(alert.kind);
  const body = (
    <div className={`flex min-w-0 flex-1 items-start gap-3 px-4 py-3.5 ${unread ? 'bg-gold/[0.025]' : ''}`}>
      <span
        className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl border ${
          SEVERITY_CHIP[alert.severity] ?? 'border-white/10 bg-white/[0.04] text-slate-400'
        } ${unread ? '' : 'opacity-60'}`}
      >
        <Icon className="h-3.5 w-3.5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <p className={`truncate text-xs font-semibold ${unread ? 'text-white' : 'text-slate-400'}`}>{alert.title}</p>
          {showKind && (
            <span className="rounded-md border border-white/[0.06] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide text-slate-500">
              {alert.kind.replace(/_/g, ' ')}
            </span>
          )}
          {unread && (
            <span className="ml-auto flex items-center gap-1 text-[9px] font-bold uppercase tracking-wide text-gold">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-gold" />
              new
            </span>
          )}
        </div>
        <p className={`mt-1 break-words text-[11px] leading-relaxed ${unread ? 'text-slate-400' : 'text-slate-600'}`}>
          {alert.body}
        </p>
        <p className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-600">
          <span className={`h-1.5 w-1.5 rounded-full ${SEVERITY_TONE[alert.severity] ?? 'bg-slate-500'}`} />
          <LiveTime iso={alert.createdAt} />
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex items-stretch transition hover:bg-white/[0.025]">
      {alert.url ? (
        <Link href={alert.url} className="min-w-0 flex-1">
          {body}
        </Link>
      ) : (
        <div className="min-w-0 flex-1">{body}</div>
      )}
      {onRead && unread && (
        <div className="flex items-center pr-3">
          <button
            type="button"
            onClick={onRead}
            aria-label={`Mark ${alert.title} as read`}
            title="Mark read"
            className="grid h-8 w-8 place-items-center rounded-lg border border-white/10 bg-white/[0.03] text-slate-500 transition hover:border-mint-400/40 hover:text-mint-300"
          >
            <Check className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

/** Permanent / 24h / 7d / 30d quick picks shared by every restriction dialog. */
function DurationPicker({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <div>
      <p className="label mb-1.5">Duration</p>
      <div className="grid grid-cols-4 gap-1.5">
        {BAN_DURATIONS.map((option) => {
          const active = option.hours === 0 ? !value : Number(value) === option.hours;
          return (
            <button
              key={option.label}
              type="button"
              onClick={() => onChange(option.hours ? String(option.hours) : '')}
              aria-pressed={active}
              className={`rounded-xl border px-1 py-2 text-[11px] font-semibold transition ${
                active
                  ? 'border-mint-400/40 bg-mint-400/10 text-mint-300'
                  : 'border-white/10 bg-white/[0.02] text-slate-400 hover:text-white'
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 text-[10px] leading-relaxed text-slate-500">
        {value
          ? 'Lifts automatically when the time is up — no follow-up needed.'
          : 'Permanent until a moderator removes it.'}
      </p>
    </div>
  );
}

function IpBanRow({ ban, busy, onRemove }: { ban: AdminIpBan; busy: boolean; onRemove: () => void }) {
  const expired = ban.expiresAt ? new Date(ban.expiresAt) < new Date() : false;
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-3">
      <code className="break-all font-mono text-xs text-slate-200">{ban.ip}</code>
      <span className={`pill ${expired ? 'border-white/10 bg-white/[0.04] text-slate-500' : 'border-coral/25 bg-coral/10 text-coral'}`}>
        {ban.expiresAt ? (expired ? 'expired' : `until ${fmtDate(ban.expiresAt)}`) : 'permanent'}
      </span>
      <span className="min-w-0 truncate text-[11px] text-slate-500">{ban.reason}</span>
      <span className="ml-auto text-[10px] text-slate-600">{ban.createdBy ?? 'owner'} · {fmtDate(ban.createdAt)}</span>
      <button type="button" onClick={onRemove} disabled={busy} className="btn-ghost btn-sm">
        {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserCheck className="h-3 w-3" />}
        Unblock
      </button>
    </div>
  );
}

function DeviceBanRow({ ban, busy, onRemove }: { ban: AdminDeviceBan; busy: boolean; onRemove: () => void }) {
  const expired = ban.expiresAt ? new Date(ban.expiresAt) < new Date() : false;
  return (
    <div className="flex flex-wrap items-center gap-2 px-4 py-3">
      <Laptop className="h-3.5 w-3.5 shrink-0 text-slate-500" />
      <code className="break-all font-mono text-xs text-slate-200">{ban.deviceId.slice(0, 16)}{ban.deviceId.length > 16 ? '…' : ''}</code>
      {ban.account && <span className="pill border-white/10 bg-white/[0.04] text-slate-400">@{ban.account}</span>}
      {ban.fingerprint && (
        <code className="hidden break-all font-mono text-[10px] text-slate-600 sm:inline" title={ban.fingerprint}>
          fp {ban.fingerprint.slice(0, 10)}
        </code>
      )}
      <span className={`pill ${expired ? 'border-white/10 bg-white/[0.04] text-slate-500' : 'border-coral/25 bg-coral/10 text-coral'}`}>
        {ban.expiresAt ? (expired ? 'expired' : `until ${fmtDate(ban.expiresAt)}`) : 'permanent'}
      </span>
      <span className="min-w-0 truncate text-[11px] text-slate-500">{ban.reason}</span>
      <span className="ml-auto text-[10px] text-slate-600">{ban.createdBy ?? 'owner'} · {fmtDate(ban.createdAt)}</span>
      <button type="button" onClick={onRemove} disabled={busy} className="btn-ghost btn-sm">
        {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserCheck className="h-3 w-3" />}
        Unblock
      </button>
    </div>
  );
}

function ReportCard({
  report,
  onBanIp,
  onBanUser,
  busy,
}: {
  report: FraudGroup;
  onBanIp: () => void;
  onBanUser: (user: AdminUser) => void;
  busy: string | null;
}) {
  return (
    <div className="card p-4">
      <div className="flex flex-wrap items-center gap-2">
        <code className="break-all font-mono text-sm text-white">{report.ip}</code>
        <span className="pill border-coral/25 bg-coral/10 text-coral">{report.accounts} accounts</span>
        <span className="text-[11px] text-slate-500">{report.events} offer events · {fmtDate(report.lastSeen)}</span>
        <button type="button" onClick={onBanIp} className="btn-ghost btn-sm ml-auto text-coral">
          <Ban className="h-3 w-3" /> Block IP
        </button>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {report.accountsDetail.map((account) => (
          <button
            key={account.id}
            type="button"
            onClick={() =>
              onBanUser({
                id: account.id,
                username: account.username,
                status: account.status,
                statusReason: null,
                statusUntil: null,
                email: '',
                role: account.role ?? 'user',
                balanceCents: 0,
                lifetimeEarnedCents: 0,
                xp: 0,
                createdAt: new Date().toISOString(),
                lastLoginAt: null,
                offersCompleted: 0,
                sessions: 0,
                lastIp: report.ip,
                devices: 0,
                deviceId: null,
                fingerprint: null,
                deviceCountry: null,
                vpnSuspected: false,
              })
            }
            className="pill border-white/10 bg-white/[0.04] text-slate-300 hover:border-coral/30 hover:text-coral"
            title={account.role === 'owner' ? `${account.username} is an owner account` : `Ban ${account.username}`}
            disabled={account.status === 'banned' || account.role === 'owner'}
          >
            <UserX className="h-2.5 w-2.5" />
            {account.username}
            {account.status !== 'active' && <span className="text-[9px] uppercase text-slate-500">{account.status}</span>}
          </button>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] uppercase tracking-[0.16em] text-slate-600">offers</span>
        {report.offers.slice(0, 6).map((offer) => (
          <span key={offer} className="rounded-md bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
            {offer}
          </span>
        ))}
      </div>
      {busy && <p className="mt-2 text-[10px] text-slate-600">Applying action…</p>}
    </div>
  );
}
