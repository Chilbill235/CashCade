'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  ExternalLink,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  ShieldAlert,
  Snowflake,
  UserCheck,
  Wallet,
  X,
} from '@/components/icons';
import type { AdminUser, AdminUserDetail } from '@/lib/admin';
import type { OwnerAlert } from '@/lib/alerts';
import { formatCents, formatDateTime } from '@/lib/format';
import { CopyValue, MaskedIp, RelativeTime, RoleBadge, StatusPill } from './admin-ui';

export type DrawerTarget = {
  userId?: string | null;
  user?: AdminUser | null;
  alert?: OwnerAlert | null;
};

const PRESET_REASONS = [
  'Multiple accounts',
  'Fake offer completion',
  'VPN or proxy abuse',
  'Payment abuse',
  'Reviewed by staff',
];

export function UserInspectorDrawer({
  target,
  canManageRoles,
  onClose,
  runAction,
  refreshSummary,
}: {
  target: DrawerTarget | null;
  canManageRoles: boolean;
  onClose: () => void;
  runAction: (body: Record<string, unknown>, successText: string) => Promise<boolean>;
  refreshSummary: (silent?: boolean) => Promise<void>;
}) {
  const userId = target?.userId ?? target?.user?.id ?? target?.alert?.accountId ?? null;
  const alert = target?.alert ?? null;
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [mode, setMode] = useState<'credit' | 'debit'>('credit');
  const [amount, setAmount] = useState('');
  const [role, setRole] = useState<'user' | 'mod'>('user');
  const [tab, setTab] = useState<'withdrawals' | 'offers' | 'ips'>('withdrawals');
  const [alertOpen, setAlertOpen] = useState(false);

  const loadDetail = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`/api/admin/users/${userId}`, { cache: 'no-store' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not load this account.');
        return;
      }
      const next = data.detail as AdminUserDetail;
      setDetail(next);
      setRole(next.user.role === 'mod' ? 'mod' : 'user');
    } catch {
      setError('Network error while loading this account.');
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!target) return;
    setDetail(null);
    setReason('');
    setAmount('');
    setMode('credit');
    setTab('withdrawals');
    setAlertOpen(false);
    setError(null);
    if (userId) void loadDetail();
  }, [target, userId, loadDetail]);

  useEffect(() => {
    if (!target) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busy) onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [target, busy, onClose]);

  if (!target) return null;

  const user = detail?.user ?? target.user ?? null;
  const effectiveRole = user?.role ?? 'user';
  const ownerProtected = effectiveRole === 'owner';
  const alertIp = typeof alert?.meta?.ip === 'string' ? (alert.meta.ip as string) : null;
  const alertMeta = alert?.meta ?? {};

  async function act(body: Record<string, unknown>, success: string, key: string) {
    setBusy(key);
    setError(null);
    const ok = await runAction(body, success);
    setBusy(null);
    if (ok) {
      if (userId) await loadDetail();
      await refreshSummary(true);
    }
    return ok;
  }

  async function adjustBalance() {
    if (!user) return;
    const parsed = Number.parseFloat(amount);
    if (!Number.isFinite(parsed) || parsed <= 0) {
      setError('Enter a valid dollar amount.');
      return;
    }
    const cents = Math.round(parsed * 100) * (mode === 'credit' ? 1 : -1);
    if (user.balanceCents + cents < 0) {
      setError('The new balance cannot go below $0.');
      return;
    }
    if (!reason.trim()) {
      setError('Add a short audit reason for the balance change.');
      return;
    }
    const ok = await act(
      { action: 'credit', accountId: user.id, amountCents: cents, reason: reason.trim() },
      `${formatCents(Math.abs(cents))} ${mode === 'credit' ? 'credited to' : 'deducted from'} ${user.username}.`,
      'credit',
    );
    if (ok) {
      setAmount('');
      setReason('');
    }
  }

  async function banIp(ip: string) {
    if (!window.confirm(`Ban ${ip}? Every live session on this IP is signed out.`)) return;
    await act({ action: 'ban_ip', ip, reason: `Linked to ${user?.username ?? 'account'}` }, `${ip} blocked.`, `banip:${ip}`);
  }

  const parsedAmount = Math.round((Number.parseFloat(amount) || 0) * 100);
  const nextBalance = user ? user.balanceCents + (mode === 'credit' ? parsedAmount : -parsedAmount) : 0;

  return (
    <div className="fixed inset-0 z-[70]" role="dialog" aria-modal="true" aria-label="User inspector">
      <button
        type="button"
        className="absolute inset-0 bg-black/70 backdrop-blur-md"
        onClick={() => !busy && onClose()}
        aria-label="Close inspector"
      />
      <aside className="absolute right-0 top-0 flex h-full w-full flex-col border-l border-white/10 bg-[#0B0E14] shadow-[0_30px_90px_-20px_rgba(0,0,0,1)] sm:w-[27rem]">
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-white/[0.07] px-4 py-3.5">
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-300/80">Inspector</p>
            <h2 className="h-display mt-0.5 truncate text-base font-semibold text-white">
              {user ? user.username : 'Alert details'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(busy)}
            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-white/[0.08] text-slate-400 transition hover:bg-white/[0.06] hover:text-white"
            aria-label="Close inspector"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          {error && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-[11px] leading-relaxed text-rose-300">
              <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 break-words">{error}</span>
            </div>
          )}

          {alert && (
            <section className="rounded-xl border border-white/[0.07] bg-[#0E1117] p-3.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="pill border-amber-500/30 bg-amber-500/10 text-[9px] text-amber-300">
                  Alert · {alert.severity}
                </span>
                <RelativeTime iso={alert.createdAt} className="ml-auto text-[10px] text-slate-500" />
              </div>
              <p className="mt-2 break-words text-[13px] font-semibold text-white">{alert.title}</p>
              {alert.body && alert.body !== alert.title && (
                <p className="mt-1 break-words text-[11.5px] leading-relaxed text-slate-400">{alert.body}</p>
              )}
              {alertIp && (
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <MaskedIp ip={alertIp} />
                  <button
                    type="button"
                    onClick={() => void banIp(alertIp)}
                    disabled={Boolean(busy)}
                    className="admin-action admin-action-danger min-h-[40px] sm:min-h-[32px]"
                  >
                    <Ban className="h-3 w-3" /> Ban IP
                  </button>
                </div>
              )}
              {alert.url && (
                <Link
                  href={alert.url}
                  className="admin-action admin-action-sky mt-2 min-h-[40px] sm:min-h-[32px]"
                >
                  <ExternalLink className="h-3 w-3" /> Open linked page
                </Link>
              )}
              <button
                type="button"
                onClick={() => setAlertOpen((value) => !value)}
                className="mt-2 text-[10px] font-semibold text-slate-400 underline-offset-2 hover:underline"
              >
                {alertOpen ? 'Hide raw payload' : 'Show raw payload'}
              </button>
              {alertOpen && (
                <pre className="mt-2 max-h-48 overflow-auto rounded-lg border border-white/[0.06] bg-black/40 p-2.5 font-mono text-[10px] leading-relaxed text-slate-400">
                  {JSON.stringify(
                    {
                      id: alert.id,
                      kind: alert.kind,
                      severity: alert.severity,
                      title: alert.title,
                      body: alert.body,
                      accountId: alert.accountId,
                      url: alert.url,
                      meta: alertMeta,
                    },
                    null,
                    2,
                  )}
                </pre>
              )}
            </section>
          )}

          {!userId && !alert && (
            <p className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 text-center text-xs text-slate-500">
              No account is linked to this item.
            </p>
          )}

          {userId && loading && !detail && (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading account…
            </div>
          )}

          {userId && !loading && !detail && !error && !target.user && (
            <p className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 text-center text-xs text-slate-500">
              Account could not be loaded.
            </p>
          )}

          {user && (
            <>
              {/* Section A: identity & status */}
              <section className="rounded-xl border border-white/[0.07] bg-[#0E1117] p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <RoleBadge role={user.role} />
                  <StatusPill status={user.status} />
                  {user.vpnSuspected && (
                    <span className="pill border-amber-500/30 bg-amber-500/10 text-amber-300">VPN</span>
                  )}
                </div>
                <div className="mt-3 grid gap-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Email</span>
                    <span className="min-w-0 truncate text-slate-200">{user.email}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="shrink-0 text-slate-500">User ID</span>
                    <CopyValue value={user.id} label="user id" />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Age</span>
                    <span className="tabular-nums text-slate-300">{formatDateTime(user.createdAt)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-slate-500">Last login</span>
                    <span className="tabular-nums text-slate-300">{formatDateTime(user.lastLoginAt)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="shrink-0 text-slate-500">Last IP</span>
                    <MaskedIp ip={user.lastIp} />
                  </div>
                </div>
                {user.statusReason && (
                  <p className="mt-2.5 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-[10.5px] leading-relaxed text-slate-400">
                    <span className="font-semibold text-slate-500">Status reason · </span>
                    {user.statusReason}
                  </p>
                )}
                {!ownerProtected && (
                  <div className="mt-3 grid grid-cols-2 gap-1.5">
                    {user.status === 'active' ? (
                      <>
                        <button
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() => void act({ action: 'freeze', accountId: user.id, reason: reason.trim() || undefined }, `${user.username} frozen.`, 'freeze')}
                          className="admin-action admin-action-sky min-h-[44px]"
                        >
                          {busy === 'freeze' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Snowflake className="h-3.5 w-3.5" />}
                          Freeze withdrawals
                        </button>
                        <button
                          type="button"
                          disabled={Boolean(busy)}
                          onClick={() => {
                            if (!window.confirm(`Ban ${user.username} and sign them out everywhere?`)) return;
                            void act({ action: 'ban', accountId: user.id, reason: reason.trim() || undefined }, `${user.username} banned.`, 'ban');
                          }}
                          className="admin-action admin-action-danger min-h-[44px]"
                        >
                          {busy === 'ban' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ban className="h-3.5 w-3.5" />}
                          Suspend account
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() =>
                          void act(
                            { action: user.status === 'banned' ? 'unban' : 'unfreeze', accountId: user.id, reason: reason.trim() || undefined },
                            `${user.username} restored.`,
                            'restore',
                          )
                        }
                        className="admin-action admin-action-mint col-span-2 min-h-[44px]"
                      >
                        {busy === 'restore' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5" />}
                        {user.status === 'banned' ? 'Unban account' : 'Unfreeze account'}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() => void act({ action: 'revoke_sessions', accountId: user.id }, 'All sessions revoked.', 'sessions')}
                      className="admin-action col-span-2 min-h-[44px]"
                    >
                      {busy === 'sessions' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                      Sign out all sessions
                    </button>
                  </div>
                )}
                {canManageRoles && !ownerProtected && (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] p-2.5">
                    <span className="label">Role</span>
                    <select
                      value={role}
                      onChange={(event) => setRole(event.target.value as 'user' | 'mod')}
                      className="input !min-h-[40px] !w-auto flex-1 !py-1.5 text-xs"
                      aria-label="Account role"
                    >
                      <option value="user">User</option>
                      <option value="mod">Mod</option>
                    </select>
                    <button
                      type="button"
                      disabled={Boolean(busy) || role === user.role}
                      onClick={() => void act({ action: 'set_role', accountId: user.id, role }, `${user.username} is now ${role}.`, 'role')}
                      className="admin-action admin-action-gold min-h-[40px]"
                    >
                      {busy === 'role' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                      Apply
                    </button>
                  </div>
                )}
              </section>

              {/* Section B: balances */}
              <section className="rounded-xl border border-white/[0.07] bg-[#0E1117] p-3.5">
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { label: 'Available', value: formatCents(user.balanceCents), tone: 'text-emerald-300' },
                    { label: 'Earned', value: formatCents(user.lifetimeEarnedCents), tone: 'text-white' },
                    { label: 'Cashed out', value: formatCents(user.totalCashedOutCents ?? 0), tone: 'text-sky-300' },
                  ].map((item) => (
                    <div key={item.label} className="rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                      <p className="text-[9px] font-semibold uppercase tracking-[0.1em] text-slate-600">{item.label}</p>
                      <p className={`num mt-0.5 text-sm font-semibold tabular-nums ${item.tone}`}>{item.value}</p>
                    </div>
                  ))}
                </div>
                {!ownerProtected && (
                  <>
                    <div className="mt-3 flex items-center gap-1 rounded-xl border border-white/[0.07] bg-black/25 p-1">
                      <button
                        type="button"
                        onClick={() => setMode('credit')}
                        aria-pressed={mode === 'credit'}
                        className={`flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg text-[11px] font-semibold transition ${
                          mode === 'credit' ? 'bg-emerald-500/15 text-emerald-300' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Plus className="h-3 w-3" /> Credit
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode('debit')}
                        aria-pressed={mode === 'debit'}
                        className={`flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-lg text-[11px] font-semibold transition ${
                          mode === 'debit' ? 'bg-rose-500/15 text-rose-300' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Minus className="h-3 w-3" /> Debit
                      </button>
                    </div>
                    <label className="mt-2.5 block">
                      <span className="label">Amount (USD)</span>
                      <input
                        value={amount}
                        onChange={(event) => setAmount(event.target.value.replace(/[^0-9.]/g, ''))}
                        inputMode="decimal"
                        placeholder="10.00"
                        className="input mt-1.5 tabular-nums"
                        aria-label="Adjustment amount in USD"
                      />
                    </label>
                    {amount.trim() !== '' && parsedAmount > 0 && (
                      <p className="mt-1.5 text-[10px] text-slate-500">
                        New balance: <span className={nextBalance < 0 ? 'font-semibold text-rose-300' : 'font-semibold text-emerald-300'}>{formatCents(Math.max(0, nextBalance))}</span>
                        {nextBalance < 0 && ' · cannot go below $0'}
                      </p>
                    )}
                    <label className="mt-2.5 block">
                      <span className="label">Audit reason *</span>
                      <input
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        placeholder="Why is the balance changing?"
                        maxLength={200}
                        className="input mt-1.5 text-xs"
                        aria-label="Audit reason"
                      />
                    </label>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      {PRESET_REASONS.slice(0, 3).map((preset) => (
                        <button key={preset} type="button" onClick={() => setReason(preset)} className="preset-chip">
                          {preset}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => void adjustBalance()}
                      disabled={Boolean(busy)}
                      className="btn-primary mt-3 min-h-[44px] w-full justify-center text-xs"
                    >
                      {busy === 'credit' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wallet className="h-3.5 w-3.5" />}
                      Apply balance change
                    </button>
                  </>
                )}
              </section>

              {/* Section C: activity tabs */}
              <section className="rounded-xl border border-white/[0.07] bg-[#0E1117] overflow-hidden">
                <div className="flex items-center gap-1 border-b border-white/[0.07] bg-white/[0.015] p-1">
                  {(['withdrawals', 'offers', 'ips'] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setTab(item)}
                      aria-pressed={tab === item}
                      className={`min-h-[40px] flex-1 rounded-lg px-2 text-[11px] font-semibold capitalize transition ${
                        tab === item ? 'bg-emerald-500/12 text-emerald-300' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {item === 'ips' ? 'Known IPs' : item}
                    </button>
                  ))}
                </div>
                <div className="max-h-72 overflow-y-auto p-2.5">
                  {!detail && loading && <p className="py-4 text-center text-[11px] text-slate-500">Loading…</p>}
                  {detail && tab === 'withdrawals' && (
                    detail.withdrawals.length === 0 ? (
                      <p className="py-4 text-center text-[11px] text-slate-500">No withdrawals yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {detail.withdrawals.map((item) => (
                          <Link
                            key={item.id}
                            href={`/dashboard/withdrawals/${item.id}`}
                            className="flex min-h-[44px] items-center gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-2.5 text-[11px] transition hover:border-emerald-500/30 hover:bg-white/[0.04]"
                          >
                            <span className="num font-semibold tabular-nums text-white">{formatCents(item.amountCents)}</span>
                            <span className="font-mono text-[10px] text-slate-500">{item.currency} · {item.network}</span>
                            <StatusPill status={item.status} />
                            <RelativeTime iso={item.createdAt} className="ml-auto shrink-0 text-[10px] text-slate-600" />
                          </Link>
                        ))}
                      </div>
                    )
                  )}
                  {detail && tab === 'offers' && (
                    detail.offers.length === 0 ? (
                      <p className="py-4 text-center text-[11px] text-slate-500">No offer history yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {detail.offers.map((item, index) => (
                          <div
                            key={`${item.offerId}:${index}`}
                            className="flex min-h-[40px] items-center gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-2.5 text-[11px]"
                          >
                            <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-slate-300">{item.offerId}</span>
                            <StatusPill status={item.status} />
                            <span className="num tabular-nums text-slate-400">{formatCents(item.payoutCents)}</span>
                          </div>
                        ))}
                      </div>
                    )
                  )}
                  {detail && tab === 'ips' && (
                    detail.knownIps.length === 0 ? (
                      <p className="py-4 text-center text-[11px] text-slate-500">No known IP addresses.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {detail.knownIps.map((entry) => (
                          <div
                            key={entry.ip}
                            className="flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-2.5 py-2"
                          >
                            <MaskedIp ip={entry.ip} />
                            <span className="text-[10px] tabular-nums text-slate-500">
                              {entry.accounts} account{entry.accounts === 1 ? '' : 's'}
                            </span>
                            {entry.banned ? (
                              <span className="pill border-rose-500/30 bg-rose-500/10 !text-[9px] text-rose-300">Banned</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void banIp(entry.ip)}
                                disabled={Boolean(busy)}
                                className="admin-action admin-action-danger ml-auto min-h-[36px]"
                              >
                                <Ban className="h-3 w-3" /> Ban IP
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      </aside>
    </div>
  );
}
