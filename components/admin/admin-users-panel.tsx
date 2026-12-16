'use client';

import { useMemo, useState } from 'react';
import {
  Ban,
  Check,
  Clock,
  Crown,
  Globe,
  KeyRound,
  Laptop,
  Loader2,
  MessageSquare,
  Phone,
  Search,
  ShieldAlert,
  ShieldCheck,
  Snowflake,
  UserCheck,
  Users,
  Wallet,
  X,
} from '@/components/icons';
import { formatCents } from '@/lib/format';
import { LiveTime } from '@/components/ui/live-time';
import type { AdminSummary, AdminUser } from '@/lib/admin';

type Filter = 'all' | 'active' | 'frozen' | 'banned';
type Sort = 'activity' | 'risk' | 'balance' | 'name';
type BulkAction = 'ban' | 'freeze' | 'unfreeze' | 'unban' | 'warn' | 'reset_2fa';

const STATUS_TONE: Record<string, string> = {
  active: 'border-mint-400/25 bg-mint-400/10 text-mint-300',
  frozen: 'border-sky-400/25 bg-sky-400/10 text-sky-300',
  banned: 'border-coral/30 bg-coral/10 text-coral',
};

function fmtDate(value: string | null) {
  if (!value) return '—';
  // Fixed locale and UTC keep server-rendered and hydrated text identical.
  return new Date(value).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'UTC',
  });
}

export function AdminUsersPanel({
  data,
  query,
  setQuery,
  searching,
  onSearch,
  busy,
  busyFor,
  canManageRoles,
  runAction,
  openDialog,
  onSummary,
  onNotice,
  onError,
  onRefresh,
}: {
  data: AdminSummary;
  query: string;
  setQuery: (value: string) => void;
  searching: boolean;
  onSearch: (event: React.FormEvent) => void;
  busy: string | null;
  busyFor: (key: string) => boolean;
  canManageRoles: boolean;
  runAction: (body: Record<string, unknown>, successText: string) => Promise<boolean>;
  openDialog: (kind: 'ban' | 'freeze' | 'warn' | 'credit' | 'role' | 'ban_device', user: AdminUser) => void;
  onSummary: (summary: AdminSummary) => void;
  onNotice: (message: string | null) => void;
  onError: (message: string | null) => void;
  onRefresh: () => void;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [sort, setSort] = useState<Sort>('activity');
  const [selected, setSelected] = useState<string[]>([]);
  const [bulkBusy, setBulkBusy] = useState<string | null>(null);

  const counts: Record<Filter, number> = useMemo(
    () => ({
      all: data.users.length,
      active: data.users.filter((user) => user.status === 'active').length,
      frozen: data.users.filter((user) => user.status === 'frozen').length,
      banned: data.users.filter((user) => user.status === 'banned').length,
    }),
    [data.users],
  );

  const visible = useMemo(() => {
    const filtered = filter === 'all' ? data.users : data.users.filter((user) => user.status === filter);
    const sorted = [...filtered];
    if (sort === 'risk') sorted.sort((a, b) => b.riskScore - a.riskScore || b.balanceCents - a.balanceCents);
    else if (sort === 'balance') sorted.sort((a, b) => b.balanceCents - a.balanceCents);
    else if (sort === 'name') sorted.sort((a, b) => a.username.localeCompare(b.username));
    else
      sorted.sort((a, b) => {
        const left = new Date(a.lastLoginAt ?? a.createdAt).getTime();
        const right = new Date(b.lastLoginAt ?? b.createdAt).getTime();
        return right - left;
      });
    return sorted;
  }, [data.users, filter, sort]);

  const selectable = visible.filter((user) => user.role !== 'owner');
  const selectedVisible = selected.filter((id) => visible.some((user) => user.id === id && user.role !== 'owner'));
  const allSelected = selectable.length > 0 && selectable.every((user) => selected.includes(user.id));

  function toggle(id: string) {
    setSelected((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
  }

  function toggleAll() {
    if (allSelected) {
      setSelected((prev) => prev.filter((id) => !selectable.some((user) => user.id === id)));
    } else {
      setSelected(Array.from(new Set([...selected, ...selectable.map((user) => user.id)])));
    }
  }

  async function bulk(action: BulkAction) {
    const targets = visible.filter((user) => selectedVisible.includes(user.id));
    const eligible = targets.filter((user) => {
      if (action === 'unban') return user.status === 'banned';
      if (action === 'unfreeze') return user.status === 'frozen';
      if (action === 'ban') return user.status !== 'banned';
      if (action === 'freeze') return user.status === 'active';
      if (action === 'warn') return user.status !== 'banned';
      if (action === 'reset_2fa') return user.totpEnabled;
      return true;
    });
    if (!eligible.length) {
      onError('None of the selected accounts can use that action.');
      return;
    }
    if ((action === 'ban' || action === 'freeze') && typeof window !== 'undefined') {
      const label = action === 'ban' ? 'ban' : 'freeze';
      if (!window.confirm(`${label[0].toUpperCase()}${label.slice(1)} ${eligible.length} selected account${eligible.length === 1 ? '' : 's'}?`)) {
        return;
      }
    }
    setBulkBusy(action);
    onError(null);
    onNotice(null);
    let lastSummary: AdminSummary | null = null;
    let okCount = 0;
    const failures: string[] = [];
    const defaultReason =
      action === 'warn'
        ? 'Please review the Cashcade rules and complete offers honestly.'
        : action === 'ban' || action === 'freeze'
          ? 'Bulk moderation review'
          : undefined;

    for (const user of eligible) {
      try {
        const response = await fetch('/api/admin/actions', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            action,
            accountId: user.id,
            ...(defaultReason ? { reason: defaultReason } : {}),
            search: query,
          }),
        });
        const json = await response.json().catch(() => ({}));
        if (!response.ok) {
          failures.push(`${user.username}: ${json?.error ?? 'failed'}`);
          continue;
        }
        okCount += 1;
        if (json?.summary) lastSummary = json.summary as AdminSummary;
      } catch {
        failures.push(`${user.username}: network error`);
      }
    }
    setBulkBusy(null);
    if (lastSummary) onSummary(lastSummary);
    setSelected([]);
    if (failures.length) onError(`${okCount} updated, ${failures.length} failed — ${failures.slice(0, 2).join(' · ')}`);
    else onNotice(`${okCount} account${okCount === 1 ? '' : 's'} updated.`);
    onRefresh();
  }

  return (
    <div className="space-y-3">
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 p-3 sm:p-4">
          <form onSubmit={onSearch} className="flex items-center gap-2 rounded-2xl border border-white/[0.08] bg-ink-950/55 p-1.5 transition focus-within:border-mint-400/35 focus-within:shadow-[0_0_0_3px_rgba(78,242,192,0.06)]">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                className="w-full rounded-xl bg-transparent py-2 pl-9 pr-2 text-base text-white outline-none placeholder:text-slate-600 sm:text-sm"
                placeholder="Search email, username or account id"
                aria-label="Search accounts"
              />
            </div>
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            <button type="submit" className="btn-primary btn-sm shrink-0 px-4" disabled={searching}>
              {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              <span className="hidden sm:inline">Search</span>
            </button>
          </form>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'active', 'frozen', 'banned'] as const).map((option) => {
                const active = filter === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setFilter(option)}
                    aria-pressed={active}
                    className={`inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold capitalize transition ${
                      active
                        ? option === 'banned'
                          ? 'border-coral/40 bg-coral/10 text-coral'
                          : option === 'frozen'
                            ? 'border-sky-400/40 bg-sky-400/10 text-sky-300'
                            : option === 'active'
                              ? 'border-mint-400/40 bg-mint-400/10 text-mint-300'
                              : 'border-white/25 bg-white/[0.08] text-white'
                        : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-white'
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${active ? 'bg-current' : 'bg-slate-600'}`} />
                    {option}
                    <span className={`rounded-full px-1.5 py-px text-[9px] tabular-nums ${active ? 'bg-black/20' : 'bg-white/[0.05]'}`}>
                      {counts[option]}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-2">
              <label className="sr-only" htmlFor="user-sort">
                Sort accounts
              </label>
              <select
                id="user-sort"
                value={sort}
                onChange={(event) => setSort(event.target.value as Sort)}
                className="input min-h-0 w-auto py-1.5 text-[11px]"
              >
                <option value="activity">Newest activity</option>
                <option value="risk">Highest risk</option>
                <option value="balance">Highest balance</option>
                <option value="name">Username A–Z</option>
              </select>
            </div>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] bg-white/[0.015] px-4 py-2.5 text-[11px] text-slate-500">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleAll}
              disabled={!selectable.length}
              className="inline-flex items-center gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-2 py-1 text-[10px] font-medium text-slate-300 transition hover:border-white/20 disabled:opacity-40"
            >
              <span
                className={`grid h-3.5 w-3.5 place-items-center rounded border ${
                  allSelected ? 'border-mint-400 bg-mint-400 text-ink-950' : 'border-white/20'
                }`}
              >
                {allSelected && <Check className="h-2.5 w-2.5" />}
              </span>
              Select all
            </button>
            <span>
              {visible.length} of {data.users.length} account{data.users.length === 1 ? '' : 's'}
              {data.search ? ` · matching “${data.search}”` : ''}
            </span>
          </div>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-mint-400/70" /> live
          </span>
        </div>
      </div>

      {selectedVisible.length > 0 && (
        <div className="card sticky top-2 z-20 flex flex-wrap items-center gap-2 border-mint-400/25 bg-ink-900/90 p-2.5 backdrop-blur-xl">
          <span className="pill border-mint-400/25 bg-mint-400/10 text-mint-300">
            <Users className="h-3 w-3" /> {selectedVisible.length} selected
          </span>
          <div className="ml-auto flex flex-wrap gap-1.5">
            <button type="button" onClick={() => void bulk('warn')} disabled={Boolean(bulkBusy)} className="admin-action admin-action-gold">
              {bulkBusy === 'warn' ? <Loader2 className="h-3 w-3 animate-spin" /> : <MessageSquare className="h-3 w-3" />} Warn
            </button>
            <button type="button" onClick={() => void bulk('freeze')} disabled={Boolean(bulkBusy)} className="admin-action admin-action-sky">
              {bulkBusy === 'freeze' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Snowflake className="h-3 w-3" />} Freeze
            </button>
            <button type="button" onClick={() => void bulk('unfreeze')} disabled={Boolean(bulkBusy)} className="admin-action admin-action-mint">
              {bulkBusy === 'unfreeze' ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserCheck className="h-3 w-3" />} Unfreeze
            </button>
            <button type="button" onClick={() => void bulk('unban')} disabled={Boolean(bulkBusy)} className="admin-action admin-action-mint">
              {bulkBusy === 'unban' ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserCheck className="h-3 w-3" />} Unban
            </button>
            <button type="button" onClick={() => void bulk('ban')} disabled={Boolean(bulkBusy)} className="admin-action admin-action-danger">
              {bulkBusy === 'ban' ? <Loader2 className="h-3 w-3 animate-spin" /> : <Ban className="h-3 w-3" />} Ban
            </button>
            {canManageRoles && (
              <button type="button" onClick={() => void bulk('reset_2fa')} disabled={Boolean(bulkBusy)} className="admin-action">
                {bulkBusy === 'reset_2fa' ? <Loader2 className="h-3 w-3 animate-spin" /> : <ShieldCheck className="h-3 w-3" />} Reset 2FA
              </button>
            )}
            <button
              type="button"
              onClick={() => setSelected([])}
              className="admin-action"
              title="Clear selection"
            >
              <X className="h-3 w-3" /> Clear
            </button>
          </div>
        </div>
      )}

      {visible.length === 0 ? (
        <div className="card flex flex-col items-center gap-2 px-4 py-12 text-center">
          <span className="grid h-12 w-12 place-items-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-slate-500">
            <Search className="h-5 w-5" />
          </span>
          <p className="text-sm font-medium text-slate-300">No matching accounts</p>
          <p className="max-w-xs text-xs leading-relaxed text-slate-500">
            {data.users.length === 0
              ? 'Try another email, username or account id.'
              : `There are no ${filter} accounts in this search. Pick another filter or clear the search.`}
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {visible.map((user) => {
            const selectedRow = selected.includes(user.id);
            const owner = user.role === 'owner';
            return (
              <article
                key={user.id}
                className={`card relative overflow-hidden transition duration-200 hover:border-white/[0.16] ${
                  selectedRow ? 'border-mint-400/35 bg-mint-400/[0.025]' : ''
                } ${user.status === 'banned' ? 'border-coral/20' : user.status === 'frozen' ? 'border-sky-400/20' : ''}`}
              >
                <div className="flex gap-3 p-3.5 sm:gap-4 sm:p-4">
                  {!owner && (
                    <button
                      type="button"
                      onClick={() => toggle(user.id)}
                      aria-label={`Select ${user.username}`}
                      aria-pressed={selectedRow}
                      className={`mt-1 grid h-5 w-5 shrink-0 place-items-center rounded-md border transition ${
                        selectedRow
                          ? 'border-mint-400 bg-mint-400 text-ink-950'
                          : 'border-white/20 bg-white/[0.03] text-transparent hover:border-mint-400/60'
                      }`}
                    >
                      <Check className="h-3 w-3" />
                    </button>
                  )}
                  {owner && <span className="mt-1 w-5 shrink-0" aria-hidden="true" />}

                  <span
                    className={`relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl font-display text-lg font-semibold shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12)] sm:h-14 sm:w-14 sm:text-xl ${
                      owner
                        ? 'bg-gradient-to-br from-gold/35 to-gold/5 text-gold ring-1 ring-gold/35'
                        : user.status === 'banned'
                          ? 'bg-gradient-to-br from-coral/25 to-coral/5 text-coral ring-1 ring-coral/25'
                          : user.role === 'mod'
                            ? 'bg-gradient-to-br from-plum-500/45 to-plum-500/10 text-plum-200 ring-1 ring-plum-500/35'
                            : 'bg-gradient-to-br from-plum-500/30 to-mint-400/10 text-plum-200 ring-1 ring-white/10'
                    }`}
                  >
                    {user.username.slice(0, 1).toUpperCase()}
                    {user.vpnSuspected && (
                      <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full border-2 border-ink-900 bg-coral text-[8px] font-bold text-ink-950">
                        !
                      </span>
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="max-w-full truncate text-base font-semibold text-white">{user.username}</p>
                          <span className={`pill ${STATUS_TONE[user.status] ?? 'border-white/10 bg-white/[0.04] text-slate-300'}`}>
                            <span className="h-1.5 w-1.5 rounded-full bg-current" />
                            {user.status}
                          </span>
                          {user.role !== 'user' && (
                            <span className={`pill ${owner ? 'border-gold/35 bg-gold/10 text-gold' : 'border-plum-500/35 bg-plum-500/15 text-plum-200'}`}>
                              {owner && <Crown className="h-2.5 w-2.5" />}
                              {user.role}
                            </span>
                          )}
                          {user.totpEnabled && (
                            <span className="pill border-mint-400/25 bg-mint-400/10 text-mint-300" title="Authenticator 2FA enabled">
                              <ShieldCheck className="h-2.5 w-2.5" /> 2FA
                            </span>
                          )}
                          {user.phoneVerified && (
                            <span className="pill border-sky-400/25 bg-sky-400/10 text-sky-300" title={user.phoneNumber ?? 'Phone verified'}>
                              <Phone className="h-2.5 w-2.5" /> Phone
                            </span>
                          )}
                          {user.vpnSuspected && (
                            <span className="pill border-coral/30 bg-coral/10 text-coral">
                              <ShieldAlert className="h-2.5 w-2.5" /> VPN / proxy
                            </span>
                          )}
                        </div>
                        <p className="mt-1 truncate text-xs text-slate-500">{user.email || 'No email on file'}</p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {user.status !== 'active' && user.statusUntil && (
                          <span className="pill border-white/10 bg-white/[0.04] text-slate-400">
                            <Clock className="h-2.5 w-2.5" /> until {fmtDate(user.statusUntil)}
                          </span>
                        )}
                        {user.riskScore > 0 && (
                          <span
                            className={`pill ${
                              user.riskScore >= 30
                                ? 'border-coral/30 bg-coral/10 text-coral'
                                : 'border-gold/25 bg-gold/10 text-gold'
                            }`}
                            title="Fraud risk score from shared-network and VPN signals"
                          >
                            <ShieldAlert className="h-2.5 w-2.5" /> risk {user.riskScore}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-600">Balance</p>
                        <p className={`num mt-0.5 text-sm font-semibold ${user.balanceCents > 0 ? 'text-mint-300' : 'text-slate-300'}`}>
                          {formatCents(user.balanceCents)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-600">Lifetime</p>
                        <p className="num mt-0.5 text-sm font-semibold text-slate-200">{formatCents(user.lifetimeEarnedCents)}</p>
                      </div>
                      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-600">Offers / xp</p>
                        <p className="num mt-0.5 text-sm font-semibold text-slate-200">
                          {user.offersCompleted} <span className="text-[10px] font-medium text-slate-500">· {user.xp} XP</span>
                        </p>
                      </div>
                      <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                        <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-600">Sessions / devices</p>
                        <p className="num mt-0.5 text-sm font-semibold text-slate-200">
                          {user.sessions} <span className="text-[10px] font-medium text-slate-500">· {user.devices} dev</span>
                        </p>
                      </div>
                    </div>

                    <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-600">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 shrink-0" /> Joined {fmtDate(user.createdAt)}
                      </span>
                      <span>Last login {user.lastLoginAt ? <LiveTime iso={user.lastLoginAt} /> : 'never'}</span>
                      {user.lastIp && (
                        <span className="inline-flex items-center gap-1 break-all font-mono">
                          <Globe className="h-3 w-3 shrink-0" /> {user.lastIp}
                        </span>
                      )}
                      {user.devices > 0 && (
                        <span
                          className="inline-flex items-center gap-1 break-all font-mono"
                          title={`Device id: ${user.deviceId ?? 'unknown'}${user.fingerprint ? `\nFingerprint: ${user.fingerprint}` : ''}`}
                        >
                          <Laptop className="h-3 w-3 shrink-0" /> {user.deviceId?.slice(0, 8) ?? 'unknown'}
                          {user.fingerprint ? ` · fp ${user.fingerprint.slice(0, 10)}` : ''}
                        </span>
                      )}
                    </div>

                    {user.statusReason && (
                      <p className="mt-2 flex max-w-full items-start gap-1.5 rounded-xl border border-coral/20 bg-coral/[0.06] px-2.5 py-1.5 text-[11px] leading-relaxed text-coral/90">
                        <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" />
                        <span className="min-w-0 break-words">
                          <span className="font-semibold">Reason:</span> {user.statusReason}
                        </span>
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 border-t border-white/[0.05] bg-white/[0.012] px-3.5 py-2.5 sm:px-4">
                  {owner ? (
                    <span className="pill ml-auto border-gold/25 bg-gold/10 text-gold">
                      <Crown className="h-3 w-3" /> Owner protected
                    </span>
                  ) : (
                    <>
                      {user.status === 'banned' ? (
                        <button
                          type="button"
                          className="admin-action admin-action-mint"
                          disabled={busyFor(`unban${user.id}`)}
                          onClick={() => void runAction({ action: 'unban', accountId: user.id }, `${user.username} restored.`)}
                        >
                          {busyFor(`unban${user.id}`) ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserCheck className="h-3 w-3" />}
                          Unban
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="admin-action admin-action-danger"
                            onClick={() => openDialog('ban', user)}
                          >
                            <Ban className="h-3 w-3" /> Ban
                          </button>
                          {user.status === 'frozen' ? (
                            <button
                              type="button"
                              className="admin-action admin-action-mint"
                              disabled={busyFor(`unfreeze${user.id}`)}
                              onClick={() => void runAction({ action: 'unfreeze', accountId: user.id }, `${user.username} unfrozen.`)}
                            >
                              {busyFor(`unfreeze${user.id}`) ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserCheck className="h-3 w-3" />}
                              Unfreeze
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="admin-action admin-action-sky"
                              onClick={() => openDialog('freeze', user)}
                            >
                              <Snowflake className="h-3 w-3" /> Freeze
                            </button>
                          )}
                        </>
                      )}
                      {user.status !== 'banned' && (
                        <button
                          type="button"
                          className="admin-action admin-action-gold"
                          onClick={() => openDialog('warn', user)}
                        >
                          <MessageSquare className="h-3 w-3" /> Warn
                        </button>
                      )}
                      <button
                        type="button"
                        className="admin-action admin-action-gold"
                        onClick={() => openDialog('credit', user)}
                      >
                        <Wallet className="h-3 w-3" /> Adjust
                      </button>
                      {canManageRoles && (
                        <button
                          type="button"
                          className="admin-action"
                          onClick={() => openDialog('role', user)}
                        >
                          <Crown className="h-3 w-3" /> Role
                        </button>
                      )}
                      {canManageRoles && user.deviceId && (
                        <button
                          type="button"
                          className="admin-action admin-action-danger"
                          title={`Block device ${user.deviceId}`}
                          onClick={() => openDialog('ban_device', user)}
                        >
                          <Laptop className="h-3 w-3" /> Device
                        </button>
                      )}
                      <button
                        type="button"
                        className="admin-action"
                        title="Revoke all sessions"
                        disabled={busyFor(`revoke_sessions${user.id}`)}
                        onClick={() =>
                          void runAction({ action: 'revoke_sessions', accountId: user.id }, `Signed ${user.username} out everywhere.`)
                        }
                      >
                        {busyFor(`revoke_sessions${user.id}`) ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <KeyRound className="h-3 w-3" />
                        )}
                        Sessions
                      </button>
                      {canManageRoles && user.totpEnabled && (
                        <button
                          type="button"
                          className="admin-action admin-action-gold"
                          title="Disable authenticator 2FA for this account"
                          disabled={busyFor(`reset_2fa${user.id}`)}
                          onClick={() =>
                            void runAction({ action: 'reset_2fa', accountId: user.id }, `${user.username}'s authenticator 2FA was reset.`)
                          }
                        >
                          {busyFor(`reset_2fa${user.id}`) ? (
                            <Loader2 className="h-3 w-3 animate-spin" />
                          ) : (
                            <ShieldCheck className="h-3 w-3" />
                          )}
                          Reset 2FA
                        </button>
                      )}
                    </>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
