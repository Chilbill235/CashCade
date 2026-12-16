'use client';

import { useEffect, useMemo, useState } from 'react';
import { Filter, Loader2, Search, SlidersHorizontal, UserRound, X } from '@/components/icons';
import type { AdminSummary, AdminUser } from '@/lib/admin';
import { formatCents, formatDateTime } from '@/lib/format';
import { MaskedIp, RelativeTime, RoleBadge, StatusPill, useDebouncedValue } from './admin-ui';
import type { DrawerTarget } from './user-inspector-drawer';

type FilterKey = 'all' | 'staff' | 'high' | 'restricted';
type SortKey = 'balance' | 'lifetime' | 'newest' | 'active';

const HIGH_BALANCE_CENTS = 10_000;

export function AdminUsersTab({
  data,
  query,
  searching,
  canManageRoles,
  onSearch,
  onOpenUser,
  onRefresh,
}: {
  data: AdminSummary;
  query: string;
  searching: boolean;
  canManageRoles: boolean;
  onSearch: (q: string) => void;
  onOpenUser: (target: DrawerTarget) => void;
  onRefresh: () => void;
}) {
  const [input, setInput] = useState(query);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [sort, setSort] = useState<SortKey>('balance');
  const debounced = useDebouncedValue(input, 350);

  useEffect(() => {
    if (debounced.trim() !== query.trim()) onSearch(debounced.trim());
  }, [debounced, query, onSearch]);

  useEffect(() => {
    setInput(query);
  }, [query]);

  const counts = useMemo(
    () => ({
      all: data.users.length,
      staff: data.users.filter((user) => user.role === 'mod' || user.role === 'owner').length,
      high: data.users.filter((user) => user.balanceCents >= HIGH_BALANCE_CENTS).length,
      restricted: data.users.filter((user) => user.status === 'banned' || user.status === 'frozen').length,
    }),
    [data.users],
  );

  const visible = useMemo(() => {
    const filtered = data.users.filter((user) => {
      if (filter === 'all') return true;
      if (filter === 'staff') return user.role === 'mod' || user.role === 'owner';
      if (filter === 'high') return user.balanceCents >= HIGH_BALANCE_CENTS;
      return user.status === 'banned' || user.status === 'frozen';
    });
    const sorted = [...filtered];
    if (sort === 'balance') sorted.sort((a, b) => b.balanceCents - a.balanceCents);
    else if (sort === 'lifetime') sorted.sort((a, b) => b.lifetimeEarnedCents - a.lifetimeEarnedCents);
    else if (sort === 'newest') sorted.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    else
      sorted.sort(
        (a, b) =>
          Date.parse(b.lastLoginAt ?? b.createdAt) - Date.parse(a.lastLoginAt ?? a.createdAt),
      );
    return sorted;
  }, [data.users, filter, sort]);

  const FILTERS: Array<{ key: FilterKey; label: string }> = [
    { key: 'all', label: 'All users' },
    { key: 'staff', label: 'Owners & mods' },
    { key: 'high', label: 'High balance' },
    { key: 'restricted', label: 'Restricted / banned' },
  ];

  function manage(user: AdminUser) {
    onOpenUser({ userId: user.id, user });
  }

  return (
    <div className="space-y-3">
      <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E1117]">
        <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] px-3.5 py-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-emerald-500/10 text-emerald-300">
            <UserRound className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">User directory</p>
            <p className="text-[10px] text-slate-500 tabular-nums">
              {visible.length} shown · {data.users.length} loaded
            </p>
          </div>
          <button type="button" onClick={onRefresh} className="btn-ghost btn-sm ml-auto min-h-[40px] text-[11px]">
            Refresh list
          </button>
        </div>

        <div className="border-b border-white/[0.06] bg-white/[0.012] px-3.5 py-3">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="Search username, email, user ID, wallet or IP…"
                className="input !pl-9 text-xs"
                aria-label="Search users"
              />
              {searching && (
                <Loader2 className="absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-emerald-300" />
              )}
              {!searching && input && (
                <button
                  type="button"
                  onClick={() => setInput('')}
                  className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-lg text-slate-500 hover:text-white"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <label className="flex min-h-[44px] items-center gap-2 rounded-xl border border-white/[0.08] bg-white/[0.02] px-3 text-[11px] text-slate-400 sm:min-h-[42px]">
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span className="sr-only">Sort users</span>
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as SortKey)}
                className="min-w-0 flex-1 bg-transparent text-[11px] font-medium text-slate-200 outline-none"
                aria-label="Sort users"
              >
                <option value="balance">Highest available balance</option>
                <option value="lifetime">Highest lifetime earned</option>
                <option value="newest">Newest accounts</option>
                <option value="active">Recently active</option>
              </select>
            </label>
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
                    ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                    : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-white'
                }`}
              >
                {item.label}
                <span className="rounded-full bg-white/[0.06] px-1.5 py-px text-[9px] tabular-nums">{counts[item.key]}</span>
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-slate-500">
              <Filter className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-medium text-white">No users match this view</p>
            <p className="mt-1 text-xs text-slate-500">Try a different search or filter.</p>
          </div>
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[720px] border-collapse text-left">
                <thead className="sticky top-0 bg-[#141821] text-[9.5px] font-semibold uppercase tracking-[0.12em] text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Account</th>
                    <th className="px-3 py-2.5 text-right">Available</th>
                    <th className="px-3 py-2.5 text-right">Earned</th>
                    <th className="px-3 py-2.5 text-right">Cashed out</th>
                    <th className="px-3 py-2.5">Last IP</th>
                    <th className="px-3 py-2.5">Last seen</th>
                    <th className="px-4 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((user) => (
                    <tr key={user.id} className="border-t border-white/[0.05] transition hover:bg-[#141821]">
                      <td className="px-4 py-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-emerald-500/10 font-display text-xs font-semibold text-emerald-300">
                            {user.username.slice(0, 1).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 truncate text-xs font-semibold text-white">
                              {user.username}
                              {user.vpnSuspected && (
                                <span className="pill border-amber-500/30 bg-amber-500/10 !px-1.5 !py-0.5 !text-[8px] text-amber-300">VPN</span>
                              )}
                            </p>
                            <p className="truncate text-[10px] text-slate-500">{user.email}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              <RoleBadge role={user.role} compact />
                              <StatusPill status={user.status} />
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <span className="num text-xs font-semibold tabular-nums text-emerald-300">{formatCents(user.balanceCents)}</span>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <span className="num text-xs tabular-nums text-slate-300">{formatCents(user.lifetimeEarnedCents)}</span>
                      </td>
                      <td className="px-3 py-3 text-right">
                        <span className="num text-xs tabular-nums text-sky-300">{formatCents(user.totalCashedOutCents ?? 0)}</span>
                      </td>
                      <td className="px-3 py-3">
                        <MaskedIp ip={user.lastIp} />
                      </td>
                      <td className="px-3 py-3 text-[10.5px] text-slate-500">
                        <RelativeTime iso={user.lastLoginAt ?? user.createdAt} />
                      </td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => manage(user)}
                          className="admin-action admin-action-mint min-h-[36px]"
                        >
                          Manage
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="space-y-2.5 p-2.5 md:hidden">
              {visible.map((user) => (
                <article key={user.id} className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                  <div className="flex items-start gap-2.5">
                    <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-500/10 font-display text-sm font-semibold text-emerald-300">
                      {user.username.slice(0, 1).toUpperCase()}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-white">{user.username}</p>
                      <p className="truncate text-[10.5px] text-slate-500">{user.email}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1">
                        <RoleBadge role={user.role} compact />
                        <StatusPill status={user.status} />
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 grid grid-cols-3 gap-1.5">
                    {[
                      { label: 'Available', value: formatCents(user.balanceCents), tone: 'text-emerald-300' },
                      { label: 'Earned', value: formatCents(user.lifetimeEarnedCents), tone: 'text-white' },
                      { label: 'Cashed out', value: formatCents(user.totalCashedOutCents ?? 0), tone: 'text-sky-300' },
                    ].map((item) => (
                      <div key={item.label} className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2 py-1.5">
                        <p className="text-[8.5px] font-semibold uppercase tracking-[0.08em] text-slate-600">{item.label}</p>
                        <p className={`num mt-0.5 truncate text-[11.5px] font-semibold tabular-nums ${item.tone}`}>{item.value}</p>
                      </div>
                    ))}
                  </div>
                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <MaskedIp ip={user.lastIp} />
                    <span className="ml-auto text-[10px] text-slate-600" title={formatDateTime(user.lastLoginAt ?? user.createdAt)}>
                      <RelativeTime iso={user.lastLoginAt ?? user.createdAt} />
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => manage(user)}
                    className="btn-ghost mt-3 min-h-[44px] w-full justify-center text-xs"
                  >
                    Manage user →
                  </button>
                </article>
              ))}
            </div>
          </>
        )}
      </section>
      {!canManageRoles && (
        <p className="text-[10.5px] text-slate-500">
          Some controls (role changes, device blocks, device 2FA resets) are owner-only and are hidden for moderators.
        </p>
      )}
    </div>
  );
}
