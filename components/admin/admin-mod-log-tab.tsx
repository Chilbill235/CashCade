'use client';

import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ScrollText,
  Search,
  ShieldCheck,
  User as UserIcon,
  X,
} from '@/components/icons';
import type { AdminModAction, AdminSummary } from '@/lib/admin';
import { formatCents, formatDateTime } from '@/lib/format';
import { MaskedIp, RelativeTime, RoleBadge } from './admin-ui';
import type { DrawerTarget } from './user-inspector-drawer';

type ActorFilter = 'all' | 'owner' | 'admin' | 'mod';
type CategoryFilter = 'all' | 'balance' | 'ip' | 'user' | 'alerts' | 'promo' | 'maintenance' | 'other';

const CATEGORIES: Array<{ key: CategoryFilter; label: string }> = [
  { key: 'all', label: 'All actions' },
  { key: 'balance', label: 'Balance adjustments' },
  { key: 'ip', label: 'IP bans' },
  { key: 'user', label: 'User bans' },
  { key: 'alerts', label: 'Alerts cleared' },
  { key: 'promo', label: 'Promo emails' },
  { key: 'maintenance', label: 'Maintenance' },
  { key: 'other', label: 'Other' },
];

function categoryFor(action: string): CategoryFilter {
  const value = action.toLowerCase();
  if (/credit|balance|adjust/.test(value)) return 'balance';
  if (/ban_ip|unban_ip|ban_device|unban_device|dismiss_report|ip_/.test(value)) return 'ip';
  if (/alert/.test(value)) return 'alerts';
  if (/email|promo/.test(value)) return 'promo';
  if (/maintenance/.test(value)) return 'maintenance';
  if (/ban|freeze|unfreeze|warn|revoke|role|2fa|reset/.test(value)) return 'user';
  return 'other';
}

function actionTone(action: string): string {
  const category = categoryFor(action);
  if (category === 'balance') return 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';
  if (category === 'ip') return 'border-rose-500/30 bg-rose-500/10 text-rose-300';
  if (category === 'maintenance') return 'border-amber-500/30 bg-amber-500/10 text-amber-300';
  if (category === 'promo') return 'border-violet-500/30 bg-violet-500/10 text-violet-300';
  if (category === 'user') return 'border-sky-400/30 bg-sky-400/10 text-sky-300';
  return 'border-white/10 bg-white/[0.04] text-slate-300';
}

function balanceDiff(entry: AdminModAction): string | null {
  const amount = typeof entry.meta?.amountCents === 'number' ? entry.meta.amountCents : null;
  const after = typeof entry.meta?.balanceCents === 'number' ? entry.meta.balanceCents : null;
  if (amount == null || after == null) return null;
  const before = after - amount;
  return `${formatCents(before)} → ${formatCents(after)}`;
}

export function AdminModLogTab({ data, onOpenUser }: { data: AdminSummary; onOpenUser: (target: DrawerTarget) => void }) {
  const [search, setSearch] = useState('');
  const [actor, setActor] = useState<ActorFilter>('all');
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [expanded, setExpanded] = useState<number | null>(null);

  const counts = useMemo(() => {
    const out: Record<CategoryFilter, number> = {
      all: data.audit.length,
      balance: 0,
      ip: 0,
      user: 0,
      alerts: 0,
      promo: 0,
      maintenance: 0,
      other: 0,
    };
    for (const entry of data.audit) out[categoryFor(entry.action)] += 1;
    return out;
  }, [data.audit]);

  const visible = useMemo(() => {
    const needle = search.trim().toLowerCase();
    return data.audit.filter((entry) => {
      if (category !== 'all' && categoryFor(entry.action) !== category) return false;
      if (actor === 'owner' && entry.adminRole !== 'owner') return false;
      if (actor === 'admin' && entry.adminRole !== 'admin') return false;
      if (actor === 'mod' && entry.adminRole !== 'mod') return false;
      if (!needle) return true;
      const haystack = [
        entry.action,
        entry.reason ?? '',
        entry.admin ?? '',
        entry.target ?? '',
        entry.ip ?? '',
        JSON.stringify(entry.meta ?? {}),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(needle);
    });
  }, [data.audit, search, actor, category]);

  return (
    <div className="space-y-3">
      <section className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#0E1117]">
        <div className="flex flex-wrap items-center gap-2 border-b border-white/[0.07] px-3.5 py-3">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-white/[0.05] text-slate-300">
            <ScrollText className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-white">Staff audit trail</p>
            <p className="text-[10px] text-slate-500 tabular-nums">{data.audit.length} recent actions · immutable</p>
          </div>
        </div>

        <div className="border-b border-white/[0.06] bg-white/[0.012] px-3.5 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search target user, IP, action or keyword…"
              className="input !pl-9 text-xs"
              aria-label="Search mod log"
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
          <div className="mt-2.5 flex flex-col gap-2.5 lg:flex-row lg:items-center">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['all', 'owner', 'admin', 'mod'] as ActorFilter[]).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setActor(item)}
                  aria-pressed={actor === item}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-2.5 text-[10.5px] font-semibold capitalize transition ${
                    actor === item
                      ? 'border-amber-500/35 bg-amber-500/12 text-amber-300'
                      : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-white'
                  }`}
                >
                  {item === 'all' ? 'All staff' : item === 'owner' ? 'Owners' : item === 'admin' ? 'Admins' : 'Mods'}
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 lg:ml-auto">
              {CATEGORIES.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setCategory(item.key)}
                  aria-pressed={category === item.key}
                  className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full border px-2.5 text-[10.5px] font-semibold transition ${
                    category === item.key
                      ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-300'
                      : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-white'
                  }`}
                >
                  {item.label}
                  {item.key !== 'all' && <span className="rounded-full bg-white/[0.06] px-1.5 py-px text-[9px] tabular-nums">{counts[item.key]}</span>}
                </button>
              ))}
            </div>
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="px-4 py-12 text-center">
            <span className="mx-auto grid h-11 w-11 place-items-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] text-slate-500">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <p className="mt-3 text-sm font-medium text-white">No matching log entries</p>
            <p className="mt-1 text-xs text-slate-500">Every moderation action writes an immutable row here.</p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {visible.map((entry) => {
              const open = expanded === entry.id;
              const diff = balanceDiff(entry);
              const isClickable = Boolean(entry.targetId);
              const metaEntries = Object.entries(entry.meta ?? {}).filter(([, value]) => value !== null && value !== undefined && value !== '');
              return (
                <article key={entry.id} className="px-3.5 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`pill !px-2 !py-0.5 !text-[9.5px] ${actionTone(entry.action)}`}>
                      {entry.action.replace(/_/g, ' ')}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400">
                      <RoleBadge role={entry.adminRole} compact />
                      {entry.admin ?? 'system'}
                    </span>
                    <span className="text-slate-600">→</span>
                    {isClickable ? (
                      <button
                        type="button"
                        onClick={() => onOpenUser({ userId: entry.targetId ?? undefined })}
                        className="inline-flex min-h-[32px] items-center gap-1 text-[11px] font-semibold text-emerald-300 underline-offset-2 hover:underline"
                      >
                        <UserIcon className="h-3 w-3" /> {entry.target ?? 'account'}
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10.5px] text-slate-400">
                        <UserIcon className="h-3 w-3" /> {entry.target ?? 'none'}
                      </span>
                    )}
                    {diff && (
                      <span className="rounded-md border border-emerald-500/20 bg-emerald-500/[0.06] px-1.5 py-0.5 text-[9.5px] font-semibold tabular-nums text-emerald-300">
                        {diff}
                      </span>
                    )}
                    <span className="ml-auto flex items-center gap-2 text-[10px] text-slate-600 tabular-nums">
                      <span title={formatDateTime(entry.createdAt)}>
                        {new Date(entry.createdAt).toLocaleString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                          timeZone: 'UTC',
                        })}{' '}
                        UTC
                      </span>
                      <RelativeTime iso={entry.createdAt} />
                    </span>
                  </div>
                  {entry.reason && (
                    <p className="mt-1.5 break-words text-[11px] leading-relaxed text-slate-400">
                      <span className="font-semibold text-slate-500">Summary · </span>
                      {entry.reason}
                    </p>
                  )}
                  {(entry.ip || metaEntries.length > 0) && (
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      {entry.ip && <MaskedIp ip={entry.ip} />}
                      <button
                        type="button"
                        onClick={() => setExpanded(open ? null : entry.id)}
                        aria-expanded={open}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2 text-[10px] font-semibold text-slate-400 transition hover:bg-white/[0.05] hover:text-white"
                      >
                        <ChevronDown className={`h-3 w-3 transition ${open ? 'rotate-180' : ''}`} />
                        {open ? 'Hide details' : 'Details'}
                      </button>
                    </div>
                  )}
                  {open && (
                    <div className="mt-2 rounded-xl border border-white/[0.06] bg-black/30 p-2.5">
                      {metaEntries.length > 0 ? (
                        <dl className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                          {metaEntries.map(([key, value]) => (
                            <div key={key} className="flex min-w-0 items-baseline gap-2 text-[10.5px]">
                              <dt className="shrink-0 font-mono text-slate-600">{key}</dt>
                              <dd className="min-w-0 break-all font-mono text-slate-300">
                                {typeof value === 'object' ? JSON.stringify(value) : String(value)}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      ) : (
                        <p className="text-[10.5px] text-slate-500">No extra metadata recorded.</p>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {data.signals.length > 0 && (
        <details className="rounded-2xl border border-white/[0.07] bg-[#0E1117] p-3.5">
          <summary className="flex min-h-[36px] cursor-pointer items-center gap-2 text-sm font-semibold text-white">
            <ScrollText className="h-4 w-4 text-slate-400" /> Audit signals ({data.signals.length})
            <span className="ml-auto text-[10px] font-normal text-slate-500">Sign-in &amp; session events · expand</span>
          </summary>
          <div className="mt-2 divide-y divide-white/[0.05]">
            {data.signals.map((signal) => (
              <div key={signal.id} className="flex flex-wrap items-center gap-2 py-2 text-[11px]">
                <span className="font-mono text-[10px] text-slate-400">{signal.action}</span>
                <span className="text-slate-500">{signal.account ?? 'guest'}</span>
                {signal.ip && <MaskedIp ip={signal.ip} showCopy={false} />}
                <RelativeTime iso={signal.createdAt} className="ml-auto text-[10px] text-slate-600" />
              </div>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}
