'use client';

import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import { formatDateTime } from '@/lib/format';

export type AuditEvent = {
  id: number;
  action: string;
  ip: string | null;
  userAgent: string | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
};

type Filter = 'all' | 'logins' | '2fa' | 'revokes';

const ACTION_LABELS: Record<string, string> = {
  login: 'Successful login',
  login_failed: 'Failed login attempt',
  login_google: 'Google sign-in',
  login_google_backup_code_used: 'Google sign-in · backup code used',
  login_google_2fa_failed: 'Google sign-in · 2FA failed',
  logout: 'Signed out',
  session_revoked: 'Session revoked',
  sessions_revoked: 'All other sessions signed out',
  password_changed: 'Password changed',
  totp_enabled: 'Authenticator 2FA enabled',
  totp_disabled: 'Authenticator 2FA disabled',
  totp_backup_codes_regenerated: 'Backup codes regenerated',
  telegram_verified: 'Telegram mobile verification enabled',
  telegram_unlinked: 'Telegram verification unlinked',
  telegram_code_sent: 'Telegram verification code sent',
  device_approved: 'New device sign-in approved',
  device_denied: 'New device sign-in denied',
};

function labelFor(action: string): string {
  return (ACTION_LABELS[action] ?? action.replace(/_/g, ' ')).replace(/\b\w/g, (char) => char.toUpperCase());
}

function categoryFor(action: string): Filter {
  const value = action.toLowerCase();
  if (value.includes('revoke') || value.includes('logout') || value.includes('sessions_revoked')) return 'revokes';
  if (
    value.includes('totp') ||
    value.includes('2fa') ||
    value.includes('backup') ||
    value.includes('telegram') ||
    value.includes('phone')
  ) {
    return '2fa';
  }
  if (value.includes('login')) return 'logins';
  return 'logins';
}

function dotTone(action: string): string {
  const value = action.toLowerCase();
  if (value.includes('failed') || value.includes('revoke') || value.includes('denied') || value.includes('disabled')) {
    return 'bg-rose-400';
  }
  if (
    value.includes('2fa') ||
    value.includes('totp') ||
    value.includes('backup') ||
    value.includes('telegram') ||
    value.includes('phone')
  ) {
    return 'bg-amber-400';
  }
  return 'bg-emerald-400';
}

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'logins', label: 'Logins' },
  { key: '2fa', label: '2FA & Verification' },
  { key: 'revokes', label: 'Session Revokes' },
];

type Props = {
  events: AuditEvent[];
  loading?: boolean;
  error?: string | null;
  onRetry?: () => void;
  highlight?: boolean;
};

export function SecurityAuditLogCard({
  events,
  loading = false,
  error = null,
  onRetry,
  highlight = false,
}: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const list = events;

  const counts = useMemo(() => {
    const result: Record<Filter, number> = { all: list.length, logins: 0, '2fa': 0, revokes: 0 };
    for (const event of list) result[categoryFor(event.action)] += 1;
    return result;
  }, [list]);

  const visible = useMemo(
    () => (filter === 'all' ? list : list.filter((event) => categoryFor(event.action) === filter)),
    [filter, list],
  );

  const [flash, setFlash] = useState(false);
  useEffect(() => {
    if (!highlight) return;
    setFlash(true);
    const timer = window.setTimeout(() => setFlash(false), 2200);
    return () => window.clearTimeout(timer);
  }, [highlight]);

  return (
    <section
      id="security-history"
      className={`scroll-mt-24 space-y-4 rounded-2xl border bg-[#0E1117] p-5 transition-all duration-500 ${
        flash
          ? 'border-emerald-400/70 shadow-[0_0_0_3px_rgba(16,185,129,0.18),0_0_36px_rgba(16,185,129,0.16)]'
          : 'border-white/[0.08]'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold tracking-tight text-white">Login &amp; security history</h2>
          <p className="mt-0.5 text-[11px] text-slate-500">Pulled from the immutable audit log.</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
          <ShieldCheck className="h-3 w-3" /> audited
        </span>
      </div>

      <div className="flex w-full gap-1 overflow-x-auto rounded-xl border border-white/[0.06] bg-[#07080C] p-1 sm:w-fit">
        {FILTERS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setFilter(item.key)}
            aria-pressed={filter === item.key}
            className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-[10.5px] font-semibold transition ${
              filter === item.key ? 'bg-emerald-500/12 text-emerald-300' : 'text-slate-400 hover:text-white'
            }`}
          >
            {item.label}
            <span className="tabular-nums opacity-70">{loading ? '…' : counts[item.key]}</span>
          </button>
        ))}
      </div>

      {loading && list.length === 0 ? (
        <div className="flex items-center justify-center gap-2 rounded-xl border border-white/[0.06] bg-white/[0.015] py-10 text-sm text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading history…
        </div>
      ) : error && list.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-rose-500/20 bg-rose-500/[0.05] px-4 py-8 text-center">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-rose-200">
            <AlertTriangle className="h-3.5 w-3.5" /> Security history did not load
          </p>
          <p className="max-w-md text-[11px] leading-relaxed text-slate-400">{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-1 inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.1] bg-white/[0.04] px-3.5 text-[11px] font-semibold text-slate-200 transition hover:border-emerald-500/35 hover:text-emerald-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Try again
            </button>
          )}
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-xl border border-white/[0.06] bg-white/[0.015] px-4 py-8 text-center">
          <p className="text-xs font-semibold text-slate-300">
            {list.length === 0 ? 'No security events yet' : 'No events in this filter'}
          </p>
          <p className="mx-auto mt-1 max-w-md text-[11px] leading-relaxed text-slate-500">
            {list.length === 0
              ? 'Sign-ins, password changes, 2FA actions and Telegram verification will appear here.'
              : 'Choose another filter to see the rest of your security history.'}
          </p>
        </div>
      ) : (
        <>
        {error && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-3 py-2 text-[11px] text-amber-200">
            <span>Could not refresh security history. Showing the last loaded events.</span>
            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 text-[10.5px] font-semibold text-amber-200 transition hover:bg-amber-500/15"
              >
                <RefreshCw className="h-3 w-3" /> Retry
              </button>
            )}
          </div>
        )}
        <div className="max-h-[32rem] divide-y divide-white/[0.06] overflow-y-auto overflow-x-hidden pr-1">
          {visible.map((event) => {
            const meta = (event.meta ?? {}) as Record<string, unknown>;
            const bits = [
              event.ip ?? 'Unknown IP',
              typeof meta.deviceLabel === 'string' ? meta.deviceLabel : null,
              typeof meta.platform === 'string' ? meta.platform : null,
              typeof meta.sessionId === 'string' ? `Session ${meta.sessionId.slice(0, 8)}…` : null,
              typeof meta.timezone === 'string' ? meta.timezone : null,
            ].filter(Boolean);
            return (
              <div
                key={event.id}
                className="flex flex-col justify-between gap-1.5 py-3 sm:flex-row sm:items-center sm:gap-4"
              >
                <div className="min-w-0">
                  <p className="flex items-start gap-2 text-xs font-semibold text-white">
                    <span className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${dotTone(event.action)}`} />
                    <span className="min-w-0 break-words">{labelFor(event.action)}</span>
                  </p>
                  <p
                    className="mt-1 break-words font-mono text-[10.5px] leading-relaxed text-slate-500 sm:truncate sm:text-[11px]"
                    title={bits.join(' · ')}
                  >
                    {bits.join(' · ')}
                  </p>
                </div>
                <span className="shrink-0 whitespace-nowrap text-[11px] tabular-nums text-slate-400 sm:text-xs sm:text-right">
                  {formatDateTime(event.createdAt)}
                </span>
              </div>
            );
          })}
        </div>
        </>
      )}
    </section>
  );
}
