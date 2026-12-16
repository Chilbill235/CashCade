'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, ShieldCheck } from 'lucide-react';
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
  phone_verified: 'Phone number verified',
  phone_removed: 'Phone number removed',
  phone_code_sent: 'SMS verification code sent',
  device_approved: 'New device sign-in approved',
  device_denied: 'New device sign-in denied',
};

function labelFor(action: string): string {
  return (ACTION_LABELS[action] ?? action.replace(/_/g, ' ')).replace(/\b\w/g, (char) => char.toUpperCase());
}

function categoryFor(action: string): Filter {
  const value = action.toLowerCase();
  if (value.includes('revoke') || value.includes('logout') || value.includes('sessions_revoked')) return 'revokes';
  if (value.includes('totp') || value.includes('2fa') || value.includes('backup') || value.includes('phone') || value.includes('telegram')) return '2fa';
  if (value.includes('login')) return 'logins';
  return 'logins';
}

function dotTone(action: string): string {
  const value = action.toLowerCase();
  if (value.includes('failed') || value.includes('revoke') || value.includes('denied') || value.includes('disabled')) {
    return 'bg-rose-400';
  }
  if (value.includes('2fa') || value.includes('totp') || value.includes('backup') || value.includes('phone') || value.includes('telegram')) {
    return 'bg-amber-400';
  }
  return 'bg-emerald-400';
}

const FILTERS: Array<{ key: Filter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'logins', label: 'Logins' },
  { key: '2fa', label: '2FA & Backup Codes' },
  { key: 'revokes', label: 'Session Revokes' },
];

type Props = {
  events: AuditEvent[] | null;
  highlight?: boolean;
};

export function SecurityAuditLogCard({ events, highlight = false }: Props) {
  const [filter, setFilter] = useState<Filter>('all');
  const list = events ?? [];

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
        flash ? 'border-emerald-400/70 shadow-[0_0_0_3px_rgba(16,185,129,0.18),0_0_36px_rgba(16,185,129,0.16)]' : 'border-white/[0.08]'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-bold tracking-tight text-white">Login &amp; security history</h2>
          <p className="mt-0.5 text-[11px] text-slate-500">Pulled from the immutable audit log.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 rounded-xl border border-white/[0.06] bg-[#07080C] p-1">
            {FILTERS.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setFilter(item.key)}
                aria-pressed={filter === item.key}
                className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg px-2.5 text-[10.5px] font-semibold transition ${
                  filter === item.key
                    ? 'bg-emerald-500/12 text-emerald-300'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {item.label}
                <span className="tabular-nums opacity-70">{counts[item.key]}</span>
              </button>
            ))}
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-1 text-[10px] font-bold text-emerald-300">
            <ShieldCheck className="h-3 w-3" /> audited
          </span>
        </div>
      </div>

      {events === null ? (
        <div className="flex items-center gap-2 py-10 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading history…
        </div>
      ) : visible.length === 0 ? (
        <p className="py-10 text-center text-sm text-slate-500">No events in this filter yet.</p>
      ) : (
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
                    className="mt-1 truncate font-mono text-[11px] text-slate-500"
                    title={bits.join(' · ')}
                  >
                    {bits.join(' · ')}
                  </p>
                </div>
                <span className="shrink-0 text-xs tabular-nums text-slate-400 sm:text-right">
                  {formatDateTime(event.createdAt)}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
