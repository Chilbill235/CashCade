'use client';

import Link from 'next/link';
import { createPortal } from 'react-dom';
import { useCallback, useEffect, useState } from 'react';
import {
  Ban,
  Check,
  ExternalLink,
  Loader2,
  Lock,
  Minus,
  Plus,
  RotateCcw,
  ShieldAlert,
  Snowflake,
  UserCheck,
  Wallet,
  X,
} from '@/components/icons';
import type { AdminUser, AdminUserDetail, AssignableRole } from '@/lib/admin';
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

const ROLE_LABEL: Record<string, string> = {
  user: 'User',
  mod: 'Mod',
  admin: 'Admin',
  owner: 'Owner',
};

function roleLabel(role: string | null | undefined): string {
  return ROLE_LABEL[(role ?? 'user').toLowerCase()] ?? 'User';
}

function actorBadge(role: string | null | undefined): string {
  return role === 'owner' ? '👑' : '🛡️';
}

export function UserInspectorDrawer({
  target,
  viewerRole,
  viewerId,
  canAdjustBalances,
  onClose,
  runAction,
  refreshSummary,
}: {
  target: DrawerTarget | null;
  viewerRole: string;
  viewerId?: string;
  canAdjustBalances: boolean;
  onClose: () => void;
  runAction: (body: Record<string, unknown>, successText: string) => Promise<boolean>;
  refreshSummary: (silent?: boolean) => Promise<void>;
}) {
  const userId = target?.userId ?? target?.user?.id ?? target?.alert?.accountId ?? null;
  const alert = target?.alert ?? null;
  const [mounted, setMounted] = useState(false);
  const [detail, setDetail] = useState<AdminUserDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [modReason, setModReason] = useState('');
  const [section, setSection] = useState<'overview' | 'moderation' | 'money' | 'activity'>('overview');
  const [mode, setMode] = useState<'credit' | 'debit'>('credit');
  const [durationHours, setDurationHours] = useState('0');
  const [amount, setAmount] = useState('');
  const [role, setRole] = useState<AssignableRole>('user');
  const [tab, setTab] = useState<'withdrawals' | 'history'>('withdrawals');
  const [alertOpen, setAlertOpen] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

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
      setRole((next.user.role as AssignableRole) ?? 'user');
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
    setModReason('');
    setSection('overview');
    setAmount('');
    setMode('credit');
    setDurationHours('0');
    setTab('withdrawals');
    setAlertOpen(false);
    setError(null);
    setToast(null);
    if (userId) void loadDetail();
  }, [target, userId, loadDetail]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(timer);
  }, [toast]);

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

  if (!mounted || !target) return null;

  const user = detail?.user ?? target.user ?? null;
  const effectiveRole = user?.role ?? 'user';
  const isSelf = Boolean(user && viewerId && user.id === viewerId);
  const viewerIsOwner = viewerRole === 'owner';
  const viewerIsAdmin = viewerRole === 'admin';
  const viewerIsAdminLevel = viewerIsOwner || viewerIsAdmin;
  const viewerIsMod = viewerRole === 'mod';

  // Hierarchy: owner may act on any other account; admin on user/mod; mod on user only.
  const targetIsElevated = effectiveRole === 'admin' || effectiveRole === 'owner';
  const roleAllowed = viewerIsOwner
    ? true
    : viewerIsAdmin
      ? effectiveRole === 'user' || effectiveRole === 'mod'
      : false;
  const enforceAllowed = viewerIsOwner
    ? true
    : viewerIsAdmin
      ? effectiveRole === 'user' || effectiveRole === 'mod'
      : viewerIsMod
        ? effectiveRole === 'user'
        : false;
  const balanceAllowed =
    canAdjustBalances &&
    (viewerIsOwner
      ? true
      : viewerIsAdmin
        ? effectiveRole === 'user' || effectiveRole === 'mod'
        : viewerIsMod
          ? effectiveRole === 'user'
          : false);

  const roleLocked = !roleAllowed || isSelf;
  const enforceLocked = !enforceAllowed || isSelf;
  const balanceLocked = !balanceAllowed;

  const roleBase: AssignableRole[] = viewerIsOwner
    ? ['user', 'mod', 'admin', 'owner']
    : viewerIsAdminLevel
      ? ['user', 'mod']
      : [];
  const roleOptions: string[] = roleBase.includes(effectiveRole as AssignableRole)
    ? roleBase
    : [effectiveRole, ...roleBase];

  const alertIp = typeof alert?.meta?.ip === 'string' ? (alert.meta.ip as string) : null;
  const alertMeta = alert?.meta ?? {};

  async function act(body: Record<string, unknown>, success: string, key: string) {
    setBusy(key);
    setError(null);
    const ok = await runAction(body, success);
    setBusy(null);
    if (ok) {
      setToast(success);
      if (userId) await loadDetail();
      await refreshSummary(true);
    } else {
      setError('That action could not be completed. Check your role permissions and the reason, then try again.');
    }
    return ok;
  }

  async function applyRole() {
    if (!user || roleLocked) return;
    const nextRole = role as AssignableRole;
    if (nextRole === user.role) return;
    const ok = await act(
      { action: 'set_role', accountId: user.id, role: nextRole },
      `Role changed: ${roleLabel(user.role)} → ${roleLabel(nextRole)}`,
      'role',
    );
    if (ok) {
      setDetail((prev) =>
        prev ? { ...prev, user: { ...prev.user, role: nextRole } } : prev,
      );
    }
  }

  async function adjustBalance() {
    if (!user || balanceLocked) return;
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
      `${formatCents(Math.abs(cents))} ${mode === 'credit' ? 'credited to' : 'debited from'} ${user.username}.`,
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

  async function toggleStatus(
    next: 'freeze' | 'unfreeze' | 'ban' | 'unban' | 'suspend' | 'unsuspend' | 'timeout' | 'untimeout',
  ) {
    if (!user) return;
    const hours = Math.max(0, Number.parseInt(durationHours, 10) || 0);
    const reasonText = modReason.trim() || undefined;
    const durationLabel = hours > 0 ? `${hours}h` : 'no automatic end';
    if (next === 'ban') {
      if (!window.confirm(`Ban ${user.username} (${durationLabel}) and sign them out everywhere?`)) return;
      await act({ action: 'ban', accountId: user.id, reason: reasonText, hours: hours || undefined }, `${user.username} banned.`, 'status');
      return;
    }
    if (next === 'suspend') {
      if (!window.confirm(`Suspend ${user.username} (${durationLabel}) and sign them out everywhere?`)) return;
      await act({ action: 'suspend', accountId: user.id, reason: reasonText, hours: hours || undefined }, `${user.username} suspended.`, 'status');
      return;
    }
    if (next === 'timeout') {
      await act(
        { action: 'timeout', accountId: user.id, reason: reasonText, hours: hours || undefined },
        `${user.username} put on a timeout.`,
        'status',
      );
      return;
    }
    if (next === 'freeze') {
      await act({ action: 'freeze', accountId: user.id, reason: reasonText, hours: hours || undefined }, `${user.username} frozen.`, 'status');
      return;
    }
    if (next === 'unfreeze') {
      await act({ action: 'unfreeze', accountId: user.id, reason: reasonText }, `${user.username} unfrozen.`, 'status');
      return;
    }
    if (next === 'unsuspend') {
      await act({ action: 'unsuspend', accountId: user.id, reason: reasonText }, `${user.username} reinstated.`, 'status');
      return;
    }
    if (next === 'untimeout') {
      await act({ action: 'untimeout', accountId: user.id, reason: reasonText }, `${user.username} taken off timeout.`, 'status');
      return;
    }
    await act({ action: 'unban', accountId: user.id, reason: reasonText }, `${user.username} restored.`, 'status');
  }

  async function warnUser() {
    if (!user || enforceLocked) return;
    if (!modReason.trim()) {
      setError('Write a short warning message before sending it.');
      return;
    }
    await act(
      { action: 'warn', accountId: user.id, reason: modReason.trim() },
      `Warning sent to ${user.username}.`,
      'warn',
    );
  }

  async function toggleHoldOffers() {
    if (!user || enforceLocked) return;
    const next = !(user.holdOffers ?? false);
    await act(
      {
        action: 'hold_offers',
        accountId: user.id,
        enabled: next,
        reason: modReason.trim() || undefined,
      },
      next
        ? `Every offer from ${user.username} will wait for review.`
        : `Offer hold removed for ${user.username}.`,
      'hold',
    );
  }

  const parsedAmount = Math.round((Number.parseFloat(amount) || 0) * 100);
  const nextBalance = user ? user.balanceCents + (mode === 'credit' ? parsedAmount : -parsedAmount) : 0;
  const history = detail?.modHistory ?? [];

  const lockBadge = (
    <span className="pill border-amber-500/30 bg-amber-500/10 text-[9px] text-amber-300">
      <Lock className="h-2.5 w-2.5" /> Owner / Admin only
    </span>
  );

  return createPortal(
    <>
      <button
        type="button"
        className="fixed inset-0 z-50 cursor-default bg-black/75 backdrop-blur-sm"
        onClick={() => !busy && onClose()}
        aria-label="Close inspector"
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="User inspector"
        className="fixed inset-y-0 right-0 z-[60] flex w-full flex-col border-l border-white/10 bg-[#0B0E14] shadow-[-24px_0_60px_rgba(0,0,0,0.9)] sm:max-w-[460px]"
      >
        {/* Sticky drawer header stays above the page top bar and is never clipped. */}
        <div className="sticky top-0 z-10 flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.08] bg-[#0E1117] px-5 py-4">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            {user ? (
              <span
                className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl font-display text-base font-semibold ring-1 ${
                  effectiveRole === 'owner'
                    ? 'bg-amber-500/20 text-amber-300 ring-amber-500/30'
                    : effectiveRole === 'admin'
                      ? 'bg-violet-500/20 text-violet-300 ring-violet-500/30'
                      : effectiveRole === 'mod'
                        ? 'bg-emerald-500/20 text-emerald-300 ring-emerald-500/30'
                        : 'bg-emerald-500/10 text-emerald-300 ring-white/10'
                }`}
              >
                {user.username.slice(0, 1).toUpperCase()}
              </span>
            ) : (
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-amber-500/10 text-amber-300 ring-1 ring-amber-500/25">
                <ShieldAlert className="h-5 w-5" />
              </span>
            )}
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-amber-300/80">Inspector</p>
              <h2 className="h-display truncate text-base font-semibold text-white">
                {user ? user.username : 'Alert details'}
              </h2>
              {user && (
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  <RoleBadge role={user.role} compact />
                  <StatusPill status={user.status} />
                  <span className="pill border-white/10 bg-white/[0.04] text-[9px] text-slate-300">
                    {user.warningCount ?? 0} warning{(user.warningCount ?? 0) === 1 ? '' : 's'}
                  </span>
                  {user.riskScore > 0 && (
                    <span className="pill border-amber-500/25 bg-amber-500/10 text-[9px] text-amber-300">
                      Risk {user.riskScore}
                    </span>
                  )}
                  {user.holdOffers && (
                    <span className="pill border-sky-500/30 bg-sky-500/10 text-[9px] text-sky-300">
                      Offers held
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(busy)}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-white/[0.08] bg-white/[0.02] text-slate-400 transition hover:bg-white/[0.06] hover:text-white disabled:opacity-50"
            aria-label="Close inspector"
            title="Close (Esc)"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {user && (
          <nav
            aria-label="Inspector sections"
            className="grid shrink-0 grid-cols-4 gap-1 border-b border-white/[0.07] bg-[#0B0E14] px-3 py-2"
          >
            {(
              [
                { key: 'overview', label: 'Overview' },
                { key: 'moderation', label: 'Moderation' },
                { key: 'money', label: 'Money' },
                { key: 'activity', label: 'Activity' },
              ] as const
            ).map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setSection(item.key)}
                aria-pressed={section === item.key}
                className={`min-h-[40px] rounded-lg px-1 text-[11px] font-semibold transition ${
                  section === item.key
                    ? 'bg-emerald-500/12 text-emerald-300'
                    : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>
        )}

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-5 pb-[calc(6rem+env(safe-area-inset-bottom))] sm:pb-24">
          {toast && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-[11px] leading-relaxed text-emerald-200"
            >
              <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 break-words">{toast}</span>
            </div>
          )}
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2.5 text-[11px] leading-relaxed text-rose-300"
            >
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
                <Link href={alert.url} className="admin-action admin-action-sky mt-2 min-h-[40px] sm:min-h-[32px]">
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
              {/* Identity & security telemetry */}
              {section === 'overview' && (
              <section className="rounded-xl border border-white/[0.07] bg-[#0E1117] p-4">
                <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">
                  Identity &amp; security
                  {user.vpnSuspected && (
                    <span className="pill border-amber-500/30 bg-amber-500/10 text-[9px] text-amber-300">VPN</span>
                  )}
                </p>
                <dl className="mt-3 space-y-2.5 text-[11px]">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="shrink-0 text-slate-500">Email</dt>
                    <dd className="min-w-0 truncate text-right text-slate-200">{user.email}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="shrink-0 text-slate-500">User ID</dt>
                    <dd className="min-w-0 text-right">
                      <CopyValue value={user.id} label="user id" onCopied={() => setToast('User ID copied to clipboard.')} />
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="shrink-0 text-slate-500">Joined</dt>
                    <dd className="tabular-nums text-right text-slate-300">{formatDateTime(user.createdAt)}</dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="shrink-0 text-slate-500">Last active</dt>
                    <dd className="tabular-nums text-right text-slate-300">{formatDateTime(user.lastLoginAt)}</dd>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <dt className="shrink-0 text-slate-500">Last IP</dt>
                    <dd className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
                      <MaskedIp ip={user.lastIp} />
                      {user.lastIp && (
                        <button
                          type="button"
                          onClick={() => void banIp(user.lastIp as string)}
                          disabled={Boolean(busy)}
                          className="admin-action admin-action-danger min-h-[36px]"
                        >
                          <Ban className="h-3 w-3" /> Ban IP
                        </button>
                      )}
                    </dd>
                  </div>
                </dl>
                {user.statusReason && (
                  <p className="mt-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2 text-[10.5px] leading-relaxed text-slate-400">
                    <span className="font-semibold text-slate-500">Status reason · </span>
                    {user.statusReason}
                  </p>
                )}
                {detail?.knownIps?.length ? (
                  <details className="mt-3 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                    <summary className="cursor-pointer text-[10.5px] font-semibold text-slate-400">
                      Known IP addresses ({detail.knownIps.length})
                    </summary>
                    <div className="mt-2 space-y-1.5">
                      {detail.knownIps.slice(0, 8).map((entry) => (
                        <div key={entry.ip} className="flex flex-wrap items-center gap-2">
                          <MaskedIp ip={entry.ip} showCopy={false} />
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
                  </details>
                ) : null}
              </section>
              )}

              {section === 'moderation' && (
                <>
              {/* Per-user moderation controls */}
              <section className="rounded-xl border border-white/[0.07] bg-[#0E1117] p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Moderation</p>
                  <span className="pill ml-auto border-white/10 bg-white/[0.04] text-[9px] text-slate-300">
                    {user.warningCount ?? 0} warning{(user.warningCount ?? 0) === 1 ? '' : 's'}
                  </span>
                  <span className="pill border-amber-500/25 bg-amber-500/10 text-[9px] text-amber-300">
                    Risk {user.riskScore}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <div className="min-w-0 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-slate-600">Offer hold</p>
                    <p className={`mt-0.5 text-[12px] font-semibold ${user.holdOffers ? 'text-sky-300' : 'text-slate-300'}`}>
                      {user.holdOffers ? 'On — all offers wait for review' : 'Off — offers credit normally'}
                    </p>
                  </div>
                  <div className="min-w-0 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.08em] text-slate-600">Auto-mod bot</p>
                    <p className="mt-0.5 text-[12px] font-semibold text-slate-300">
                      Learns from each warning and staff action
                    </p>
                  </div>
                </div>
                <label className="mt-3 block">
                  <span className="label">Reason or warning message</span>
                  <textarea
                    value={modReason}
                    onChange={(event) => setModReason(event.target.value)}
                    placeholder="Explain the action. Required for warnings."
                    maxLength={300}
                    rows={2}
                    disabled={Boolean(busy) || enforceLocked}
                    className="input mt-1.5 min-h-[64px] resize-y text-xs disabled:opacity-60"
                    aria-label="Moderation reason or warning message"
                  />
                </label>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {PRESET_REASONS.slice(0, 4).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setModReason(preset)}
                      disabled={Boolean(busy) || enforceLocked}
                      className="preset-chip"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
                <div className="mt-3 space-y-2">
                  <button
                    type="button"
                    disabled={Boolean(busy) || enforceLocked}
                    onClick={() => void toggleHoldOffers()}
                    className={`admin-action min-h-[48px] w-full justify-center text-xs ${
                      user.holdOffers ? 'admin-action-mint' : 'admin-action-sky'
                    }`}
                  >
                    {busy === 'hold' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : user.holdOffers ? <Check className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                    {busy === 'hold'
                      ? 'Updating offer hold…'
                      : user.holdOffers
                        ? 'Stop holding offers for review'
                        : 'Hold all offers for review'}
                  </button>
                  <button
                    type="button"
                    disabled={Boolean(busy) || enforceLocked}
                    onClick={() => void warnUser()}
                    className="admin-action admin-action-gold min-h-[48px] w-full justify-center text-xs"
                  >
                    {busy === 'warn' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                    {busy === 'warn' ? 'Sending warning…' : 'Send warning to user'}
                  </button>
                </div>
                <p className="mt-2 text-[10.5px] leading-relaxed text-slate-500">
                  Each warning raises this account&apos;s warning count. The auto-mod bot can then hold offers, timeout, freeze, suspend or ban automatically based on the rules in the Moderation tab.
                </p>
                <Link
                  href="/dashboard/admin?tab=moderation"
                  className="admin-action mt-2 min-h-[40px] w-full justify-center text-[11px]"
                >
                  <ExternalLink className="h-3 w-3" /> Open auto-moderation rules
                </Link>
              </section>

              {/* Quick enforcement grid */}
              <section className="rounded-xl border border-white/[0.07] bg-[#0E1117] p-4">
                <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Quick enforcement</p>
                {enforceLocked ? (
                  <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.07] bg-white/[0.02] p-3 text-[11px] text-slate-400">
                    <Lock className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span className="min-w-0 flex-1">
                      {isSelf
                        ? 'You cannot change your own account status.'
                        : `Actions on ${roleLabel(effectiveRole)} accounts are restricted.`}
                    </span>
                    {!isSelf && lockBadge}
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    <label className="block">
                      <span className="label">Restriction duration</span>
                      <select
                        value={durationHours}
                        onChange={(event) => setDurationHours(event.target.value)}
                        disabled={Boolean(busy)}
                        className="input mt-1.5 min-h-[44px] text-xs"
                        aria-label="Restriction duration"
                      >
                        <option value="0">Permanent (timeout uses default)</option>
                        <option value="1">1 hour</option>
                        <option value="6">6 hours</option>
                        <option value="24">24 hours</option>
                        <option value="72">3 days</option>
                        <option value="168">7 days</option>
                        <option value="720">30 days</option>
                      </select>
                    </label>
                    {user.status !== 'active' && (
                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() =>
                          void toggleStatus(
                            user.status === 'banned'
                              ? 'unban'
                              : user.status === 'suspended'
                                ? 'unsuspend'
                                : user.status === 'timeout'
                                  ? 'untimeout'
                                  : 'unfreeze',
                          )
                        }
                        className="admin-action admin-action-mint min-h-[46px] w-full justify-center text-xs"
                      >
                        {busy === 'status' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserCheck className="h-3.5 w-3.5" />}
                        Restore account ({user.status})
                      </button>
                    )}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() => void toggleStatus('timeout')}
                        className="admin-action admin-action-gold min-h-[48px] justify-center !whitespace-normal text-center text-[11px] leading-tight"
                      >
                        {busy === 'status' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Snowflake className="h-3.5 w-3.5" />}
                        Timeout (short pause)
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() => void toggleStatus('freeze')}
                        className="admin-action admin-action-sky min-h-[48px] justify-center !whitespace-normal text-center text-[11px] leading-tight"
                      >
                        {busy === 'status' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Snowflake className="h-3.5 w-3.5" />}
                        Freeze account
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() => void toggleStatus('suspend')}
                        className="admin-action admin-action-danger min-h-[48px] justify-center !whitespace-normal text-center text-[11px] leading-tight"
                      >
                        {busy === 'status' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                        Suspend account
                      </button>
                      <button
                        type="button"
                        disabled={Boolean(busy)}
                        onClick={() => void toggleStatus('ban')}
                        className="admin-action admin-action-danger min-h-[48px] justify-center !whitespace-normal text-center text-[11px] leading-tight"
                      >
                        {busy === 'status' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Ban className="h-3.5 w-3.5" />}
                        Ban account
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={Boolean(busy)}
                      onClick={() => void act({ action: 'revoke_sessions', accountId: user.id }, 'All sessions signed out.', 'sessions')}
                      className="admin-action min-h-[48px] w-full justify-center text-xs"
                    >
                      {busy === 'sessions' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                      {busy === 'sessions' ? 'Signing out…' : 'Sign out all sessions'}
                    </button>
                  </div>
                )}
              </section>
                </>
              )}

              {/* Role management */}
              {section === 'overview' && (
              <section className="rounded-xl border border-white/[0.07] bg-[#0E1117] p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Role management</p>
                  {roleLocked && <span className="ml-auto">{isSelf ? <span className="pill border-white/10 bg-white/[0.04] text-[9px] text-slate-400">Your account</span> : lockBadge}</span>}
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2 rounded-lg border border-white/[0.06] bg-white/[0.02] p-3">
                  <span className="label">Role</span>
                  <select
                    value={roleLocked ? effectiveRole : role}
                    onChange={(event) => setRole(event.target.value as AssignableRole)}
                    disabled={roleLocked || Boolean(busy)}
                    className="input !min-h-[44px] !w-auto min-w-0 flex-1 !py-1.5 text-xs disabled:opacity-60"
                    aria-label="Account role"
                  >
                    {roleLocked
                      ? <option value={effectiveRole}>{roleLabel(effectiveRole)}</option>
                      : roleOptions.map((option) => (
                          <option key={option} value={option}>
                            {roleLabel(option)}
                          </option>
                        ))}
                  </select>
                  <button
                    type="button"
                    disabled={roleLocked || Boolean(busy) || role === user.role}
                    onClick={() => void applyRole()}
                    className="admin-action admin-action-gold min-h-[44px]"
                  >
                    {busy === 'role' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                    Apply
                  </button>
                </div>
                {roleLocked && !isSelf && (
                  <p className="mt-2 flex items-start gap-1.5 text-[10.5px] leading-relaxed text-slate-500">
                    <Lock className="mt-0.5 h-3 w-3 shrink-0 text-amber-300/80" />
                    Changing a {roleLabel(effectiveRole)} account&apos;s role requires Owner or Admin permissions.
                  </p>
                )}
              </section>
              )}

              {section === 'money' && (
              <section className="rounded-xl border border-white/[0.07] bg-[#0E1117] p-4">
                {/* Balance adjustment */}
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-slate-400">Balance</p>
                  {balanceLocked && <span className="ml-auto">{lockBadge}</span>}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  {[
                    { label: 'Available', value: formatCents(user.balanceCents), tone: 'text-emerald-300' },
                    { label: 'Earned', value: formatCents(user.lifetimeEarnedCents), tone: 'text-white' },
                    { label: 'Cashed Out', value: formatCents(user.totalCashedOutCents ?? 0), tone: 'text-sky-300' },
                  ].map((item) => (
                    <div key={item.label} className="min-w-0 rounded-lg border border-white/[0.06] bg-white/[0.02] px-2.5 py-2">
                      <p className="truncate text-[9px] font-semibold uppercase tracking-[0.08em] text-slate-600">{item.label}</p>
                      <p className={`num mt-0.5 truncate text-[12.5px] font-semibold tabular-nums ${item.tone}`}>{item.value}</p>
                    </div>
                  ))}
                </div>
                {balanceLocked ? (
                  <p className="mt-3 flex items-start gap-1.5 rounded-lg border border-white/[0.07] bg-white/[0.02] p-3 text-[10.5px] leading-relaxed text-slate-500">
                    <Lock className="mt-0.5 h-3 w-3 shrink-0 text-amber-300/80" />
                    Credit and debit adjustments are available to owners and admins only. Every adjustment is written to the Mod log with a reason.
                  </p>
                ) : (
                  <>
                    <div className="mt-3 flex items-center gap-1 rounded-xl border border-white/[0.07] bg-black/25 p-1">
                      <button
                        type="button"
                        onClick={() => setMode('credit')}
                        aria-pressed={mode === 'credit'}
                        className={`flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-lg text-[11px] font-semibold transition ${
                          mode === 'credit' ? 'bg-emerald-500/15 text-emerald-300' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Plus className="h-3 w-3" /> Credit
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode('debit')}
                        aria-pressed={mode === 'debit'}
                        className={`flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-lg text-[11px] font-semibold transition ${
                          mode === 'debit' ? 'bg-rose-500/15 text-rose-300' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Minus className="h-3 w-3" /> Debit
                      </button>
                    </div>
                    <label className="mt-3 block">
                      <span className="label">Amount (USD)</span>
                      <input
                        value={amount}
                        onChange={(event) => setAmount(event.target.value.replace(/[^0-9.]/g, ''))}
                        inputMode="decimal"
                        placeholder="10.00"
                        className="input mt-1.5 min-h-[44px] tabular-nums"
                        aria-label="Adjustment amount in USD"
                      />
                    </label>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {[1, 5, 10, 25, 50].map((value) => (
                        <button
                          key={value}
                          type="button"
                          onClick={() => setAmount(String(value))}
                          className={`min-h-[36px] rounded-full border px-3 text-[11px] font-semibold tabular-nums transition ${
                            amount === String(value)
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                              : 'border-white/[0.07] bg-white/[0.02] text-slate-400 hover:border-white/20 hover:text-white'
                          }`}
                        >
                          ${value}
                        </button>
                      ))}
                    </div>
                    {amount.trim() !== '' && parsedAmount > 0 && (
                      <p className="mt-2 text-[11px] text-slate-400">
                        New Balance:{' '}
                        <span className={nextBalance < 0 ? 'font-semibold text-rose-300' : 'font-semibold text-emerald-300'}>
                          {formatCents(Math.max(0, nextBalance))}
                        </span>
                        {nextBalance < 0 && ' · cannot go below $0'}
                      </p>
                    )}
                    <label className="mt-3 block">
                      <span className="label">Reason *</span>
                      <input
                        value={reason}
                        onChange={(event) => setReason(event.target.value)}
                        placeholder="Why is the balance changing?"
                        maxLength={200}
                        className="input mt-1.5 min-h-[44px] text-xs"
                        aria-label="Audit reason"
                      />
                    </label>
                    <div className="mt-2 flex flex-wrap gap-1.5">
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
                      className="btn-primary mt-4 min-h-[48px] w-full justify-center text-xs font-semibold"
                    >
                      {busy === 'credit' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Wallet className="h-3.5 w-3.5" />}
                      Apply Balance Adjustment
                    </button>
                  </>
                )}
              </section>
              )}

              {section === 'activity' && (
              <section className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0E1117]">
                {/* Recent withdrawals & mod history */}
                <div className="flex items-center gap-1 border-b border-white/[0.07] bg-white/[0.015] p-1">
                  {(['withdrawals', 'history'] as const).map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setTab(item)}
                      aria-pressed={tab === item}
                      className={`min-h-[44px] flex-1 rounded-lg px-2 text-[11px] font-semibold transition ${
                        tab === item ? 'bg-emerald-500/12 text-emerald-300' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {item === 'withdrawals' ? 'Withdrawals' : 'Mod History'}
                    </button>
                  ))}
                </div>
                <div className="max-h-80 overflow-y-auto p-2.5">
                  {!detail && loading && <p className="py-4 text-center text-[11px] text-slate-500">Loading…</p>}
                  {detail && tab === 'withdrawals' && (
                    detail.withdrawals.length === 0 ? (
                      <p className="py-4 text-center text-[11px] text-slate-500">No withdrawals yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {detail.withdrawals.slice(0, 5).map((item) => (
                          <Link
                            key={item.id}
                            href={`/dashboard/withdrawals/${item.id}`}
                            className="flex min-h-[44px] items-center gap-2 rounded-lg border border-white/[0.05] bg-white/[0.02] px-2.5 text-[11px] transition hover:border-emerald-500/30 hover:bg-white/[0.04]"
                          >
                            <span className="num font-semibold tabular-nums text-white">{formatCents(item.amountCents)}</span>
                            <span className="truncate font-mono text-[10px] text-slate-500">{item.currency} · {item.network}</span>
                            <StatusPill status={item.status} />
                            <RelativeTime iso={item.createdAt} className="ml-auto shrink-0 text-[10px] text-slate-600" />
                          </Link>
                        ))}
                      </div>
                    )
                  )}
                  {detail && tab === 'history' && (
                    history.length === 0 ? (
                      <p className="py-4 text-center text-[11px] text-slate-500">No mod actions on this account yet.</p>
                    ) : (
                      <div className="space-y-1.5">
                        {history.slice(0, 5).map((entry) => (
                          <div key={entry.id} className="rounded-lg border border-white/[0.05] bg-white/[0.02] px-2.5 py-2 text-[11px]">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-wide text-slate-300">
                                {entry.action.replace(/_/g, ' ')}
                              </span>
                              <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
                                {actorBadge(entry.adminRole)} {entry.admin ?? 'system'}
                              </span>
                              <RelativeTime iso={entry.createdAt} className="ml-auto text-[10px] text-slate-600" />
                            </div>
                            {entry.reason && (
                              <p className="mt-1 break-words text-[10.5px] leading-relaxed text-slate-400">{entry.reason}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )
                  )}
                </div>
              </section>
              )}
            </>
          )}
        </div>
      </aside>
    </>,
    document.body,
  );
}
