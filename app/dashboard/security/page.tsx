'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Download,
  FileJson,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Monitor,
  ShieldCheck,
  Smartphone,
  Trash2,
  X,
} from '@/components/icons';
import { useLive } from '@/components/live-provider';
import { ApprovalActions } from '@/components/auth/approval-actions';
import { Badge, Empty, PageHeader } from '@/components/ui';
import { formatCents, formatDateTime } from '@/lib/format';
import { LiveTime } from '@/components/ui/live-time';

type SecurityEvent = {
  id: number;
  action: string;
  ip: string | null;
  userAgent: string | null;
  meta: Record<string, any>;
  createdAt: string;
};

type Session = {
  id: string;
  current: boolean;
  label: string;
  ip: string;
  deviceId?: string | null;
  fingerprint?: string | null;
  platform?: string | null;
  timezone?: string | null;
  language?: string | null;
  screen?: string | null;
  country?: string | null;
  vpn?: boolean;
  userAgent?: string | null;
  createdAt: string;
  lastSeenAt: string;
};

type PendingApproval = {
  id: string;
  label: string;
  ip: string | null;
  createdAt: string;
  expiresAt: string;
};

const ACTION_META: Record<string, { label: string; tone: string }> = {
  login: { label: 'Signed in', tone: 'mint' },
  login_failed: { label: 'Failed sign-in', tone: 'coral' },
  login_approval_requested: { label: 'Sign-in confirmation sent', tone: 'gold' },
  login_approved: { label: 'Sign-in approved', tone: 'mint' },
  login_denied: { label: 'Sign-in denied', tone: 'coral' },
  signup: { label: 'Account created', tone: 'plum' },
  password_changed: { label: 'Password changed', tone: 'gold' },
  password_set: { label: 'Password added', tone: 'mint' },
  password_reset_requested: { label: 'Password reset requested', tone: 'gold' },
  password_reset: { label: 'Password reset', tone: 'gold' },
  login_google_blocked_2fa: { label: 'Google sign-in blocked by 2FA', tone: 'coral' },
  sessions_revoked: { label: 'Sessions revoked', tone: 'gold' },
  offer_rejected: { label: 'Offer rejected', tone: 'coral' },
  postback_rejected: { label: 'Postback rejected', tone: 'coral' },
  account_closed: { label: 'Account closed', tone: 'coral' },
  totp_setup_started: { label: 'Authenticator setup started', tone: 'gold' },
  totp_enabled: { label: 'Authenticator 2FA enabled', tone: 'mint' },
  totp_disabled: { label: 'Authenticator 2FA disabled', tone: 'coral' },
  totp_backup_regenerated: { label: 'Backup codes regenerated', tone: 'gold' },
  login_2fa_failed: { label: 'Failed 2FA code', tone: 'coral' },
  login_backup_code_used: { label: 'Backup code used', tone: 'gold' },
  phone_code_sent: { label: 'SMS code sent', tone: 'gold' },
  phone_verified: { label: 'Phone verified', tone: 'mint' },
  phone_removed: { label: 'Phone removed', tone: 'coral' },
};

export default function SecurityPage() {
  const router = useRouter();
  const { snapshot, toast } = useLive();
  const [events, setEvents] = useState<SecurityEvent[] | null>(null);
  const [stats, setStats] = useState({ logins: 0, failed: 0, revocations: 0 });
  const [sessions, setSessions] = useState<Session[] | null>(null);
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [showDelete, setShowDelete] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);

  async function load() {
    const [security, sessionData, approvalData] = await Promise.all([
      fetch('/api/security', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/auth/sessions', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
      fetch('/api/auth/approvals', { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)),
    ]);
    if (security) {
      setEvents(security.events ?? []);
      setStats(security.stats ?? { logins: 0, failed: 0, revocations: 0 });
    }
    if (sessionData) setSessions(sessionData.sessions ?? []);
    if (approvalData) setApprovals(approvalData.approvals ?? []);
  }

  // Sign-in requests can arrive while this page is open. Refreshing only the
  // approval list keeps the rest of the page (history, sessions) untouched.
  useEffect(() => {
    void load();

    let active = true;
    async function loadApprovals() {
      const response = await fetch('/api/auth/approvals', { cache: 'no-store' }).catch(() => null);
      if (!active || !response?.ok) return;
      const data = await response.json().catch(() => null);
      if (active && data) setApprovals(data.approvals ?? []);
    }

    const timer = setInterval(() => void loadApprovals(), 8_000);
    const onApproval = () => void loadApprovals();
    window.addEventListener('cashcade:approval', onApproval);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('cashcade:approval', onApproval);
    };
  }, []);

  async function revoke(sessionId: string) {
    const response = await fetch('/api/auth/sessions', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      toast(data?.error ?? 'Could not revoke that session.', 'error');
      return;
    }
    setSessions((prev) => prev?.filter((session) => session.id !== sessionId) ?? null);
    toast('Session revoked.', 'success');
    void load();
  }

  async function revokeOthers() {
    await fetch('/api/auth/sessions', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ all: true }),
    });
    toast('All other sessions signed out.', 'success');
    void load();
  }

  async function closeAccount() {
    setDeleting(true);
    try {
      const response = await fetch('/api/account/delete', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ password, confirm: confirmText }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not close the account.', 'error');
        return;
      }
      toast('Account closed. Sorry to see you go.', 'info');
      router.push('/');
      router.refresh();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Protection"
        title="Security center"
        icon={<ShieldCheck className="h-5 w-5" />}
        subtitle="Device history, login attempts, data export and account closure — all in one place."
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {[
          ['Sign-ins · 30 days', String(stats.logins), 'successful logins'],
          ['Failed attempts', String(stats.failed), 'blocked by password check'],
          ['Session revokes', String(stats.revocations), 'manual sign-outs'],
        ].map(([label, value, hint]) => (
          <div key={label} className="card p-4">
            <p className="label">{label}</p>
            <p className="num mt-2 text-2xl font-semibold text-white">{value}</p>
            <p className="mt-0.5 text-[11px] text-slate-600">{hint}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/[0.06] px-5 py-4">
            <div>
              <p className="text-sm font-semibold text-white">Login & security history</p>
              <p className="text-[11px] text-slate-500">Pulled from the immutable audit log.</p>
            </div>
            <Badge tone="mint">
              <ShieldCheck className="h-3 w-3" />
              audited
            </Badge>
          </div>

          {events === null ? (
            <div className="flex items-center gap-2 px-5 py-10 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading history…
            </div>
          ) : events.length === 0 ? (
            <div className="p-5">
              <Empty title="No history yet" body="Sign-ins and security changes will be listed here." />
            </div>
          ) : (
            <div className="max-h-[28rem] divide-y divide-white/[0.05] overflow-y-auto">
              {events.map((event) => {
                const meta = ACTION_META[event.action] ?? { label: event.action.replace(/_/g, ' '), tone: 'slate' };
                const deviceBits = [
                  typeof event.meta?.deviceLabel === 'string' ? event.meta.deviceLabel : null,
                  typeof event.meta?.platform === 'string' ? event.meta.platform : null,
                  typeof event.meta?.deviceId === 'string' ? `ID ${event.meta.deviceId.slice(0, 8)}…` : null,
                ].filter(Boolean);
                const deviceLine = deviceBits.length
                  ? deviceBits.join(' · ')
                  : event.userAgent
                    ? String(event.userAgent).slice(0, 80)
                    : event.meta?.deviceId
                      ? `Device ${String(event.meta.deviceId).slice(0, 12)}`
                      : 'Device details not recorded';
                return (
                  <div key={event.id} className="flex items-start gap-3 px-5 py-3">
                    <span className={`mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full ${meta.tone === 'coral' ? 'bg-coral' : meta.tone === 'gold' ? 'bg-gold' : 'bg-mint-400'}`} />
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-medium text-white">{meta.label}</p>
                      <p
                        className="mt-0.5 truncate text-[10px] text-slate-600"
                        title={[event.meta?.deviceId, event.meta?.deviceFingerprint, event.userAgent].filter(Boolean).join(' · ')}
                      >
                        {event.ip ?? 'unknown ip'} · {deviceLine}
                        {typeof event.meta?.timezone === 'string' && event.meta.timezone ? ` · ${event.meta.timezone}` : ''}
                      </p>
                    </div>
                    <span className="shrink-0 text-[10px] text-slate-600">{formatDateTime(event.createdAt)}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="space-y-4">
          {approvals.length > 0 && (
            <div className="card border-gold/25 p-5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Smartphone className="h-4 w-4 text-gold" />
                  <p className="text-sm font-semibold text-white">Sign-in requests</p>
                </div>
                <Badge tone="slate">{approvals.length}</Badge>
              </div>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
                A new device is waiting to sign in. Approve or deny it here. Android and desktop show the same
                buttons on the notification; on iPhone, tap the notification to open this screen.
              </p>
              <div className="mt-3 space-y-2">
                {approvals.map((approval) => (
                  <div key={approval.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                    <p className="text-[11px] font-medium text-white">{approval.label}</p>
                    <p className="mt-0.5 text-[10px] text-slate-600">
                      {approval.ip ?? 'unknown ip'} · <LiveTime iso={approval.createdAt} /> · expires{' '}
                      <LiveTime iso={approval.expiresAt} />
                    </p>
                    <div className="mt-2">
                      <ApprovalActions approvalId={approval.id} compact onResolved={() => void load()} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="card p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-white">Active sessions</p>
              <button type="button" onClick={revokeOthers} className="text-[11px] text-mint-300 hover:underline">
                Sign out others
              </button>
            </div>
            <div className="mt-3 space-y-2">
              {sessions === null ? (
                <div className="flex items-center gap-2 py-4 text-xs text-slate-500">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading…
                </div>
              ) : sessions.length === 0 ? (
                <p className="py-3 text-xs text-slate-500">No sessions found.</p>
              ) : (
                sessions.map((session) => (
                  <div key={session.id} className="rounded-xl border border-white/[0.06] bg-white/[0.02] p-3">
                    <div className="flex items-center gap-2">
                      <Monitor className="h-3.5 w-3.5 text-slate-400" />
                      <p className="truncate text-[11px] font-medium text-white">{session.label}</p>
                      {session.current && <Badge tone="mint">this</Badge>}
                    </div>
                    <p className="mt-1 break-all text-[10px] text-slate-600">
                      {session.ip} · <LiveTime iso={session.lastSeenAt} />
                      {session.platform ? ` · ${session.platform}` : ''}
                      {session.timezone ? ` · ${session.timezone}` : ''}
                    </p>
                    {(session.deviceId || session.fingerprint) && (
                      <p className="mt-0.5 break-all text-[9.5px] text-slate-600/90">
                        {session.deviceId ? `UUID ${session.deviceId}` : ''}
                        {session.deviceId && session.fingerprint ? ' · ' : ''}
                        {session.fingerprint ? `fp ${session.fingerprint.slice(0, 16)}…` : ''}
                      </p>
                    )}
                    {!session.current && (
                      <button type="button" onClick={() => void revoke(session.id)} className="mt-2 text-[10px] text-coral hover:underline">
                        Revoke session
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
            <a href="/dashboard/settings?tab=security" className="mt-3 inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-white">
              <KeyRound className="h-3 w-3" /> Change password
            </a>
          </div>

          <div className="card p-5">
            <p className="text-sm font-semibold text-white">Export your data</p>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Download a machine-readable copy of your account, or spreadsheets for your own records.
            </p>
            <div className="mt-3 space-y-2">
              <a href="/api/account/export" className="btn-ghost btn-sm w-full justify-start" download>
                <FileJson className="h-3.5 w-3.5" /> Full account JSON
              </a>
              <a href="/api/export?type=ledger" className="btn-ghost btn-sm w-full justify-start" download>
                <FileSpreadsheet className="h-3.5 w-3.5" /> Ledger CSV
              </a>
              <a href="/api/export?type=withdrawals" className="btn-ghost btn-sm w-full justify-start" download>
                <Download className="h-3.5 w-3.5" /> Withdrawals CSV
              </a>
            </div>
          </div>

          <div className="card border-coral/20 p-5">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-coral" />
              <p className="text-sm font-semibold text-white">Close account</p>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
              Permanent for this session: sign-in is disabled, sessions are revoked and the account is archived. Your
              current balance is {formatCents(snapshot.balanceCents)}.
            </p>
            <button type="button" onClick={() => setShowDelete(true)} className="btn-ghost btn-sm mt-3 w-full justify-center border-coral/30 text-coral">
              <Trash2 className="h-3.5 w-3.5" /> Request closure
            </button>
          </div>
        </div>
      </div>

      {showDelete && (
        <div className="fixed inset-0 z-[70] flex items-end justify-center overflow-y-auto bg-ink-950/75 p-4 backdrop-blur-sm sm:items-center" role="dialog" aria-modal="true">
          <div className="max-h-[calc(100dvh_-_2rem)] w-full max-w-sm animate-pop-in overflow-y-auto rounded-2xl border border-white/10 bg-ink-900 p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-semibold text-white">Close your account</p>
                <p className="mt-1 text-[11px] text-slate-500">This cannot be undone from the app.</p>
              </div>
              <button type="button" onClick={() => setShowDelete(false)} className="text-slate-500 hover:text-white" aria-label="Close">
                <X className="h-4 w-4" />
              </button>
            </div>

            {snapshot.balanceCents >= 1000 && (
              <p className="mt-3 rounded-xl border border-gold/25 bg-gold/[0.07] px-3 py-2 text-[11px] text-gold">
                Cash out your balance first — closing with $10 or more is blocked.
              </p>
            )}

            <div className="mt-4 space-y-3">
              {snapshot.account.passwordSet ? (
                <div>
                  <label className="label" htmlFor="close-password">Password</label>
                  <input
                    id="close-password"
                    type="password"
                    className="input mt-1.5"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                  />
                </div>
              ) : (
                <p className="rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-[11px] leading-relaxed text-slate-400">
                  You signed up with Google, so there is no password to enter. Typing DELETE is enough to confirm.
                </p>
              )}
              <div>
                <label className="label" htmlFor="close-confirm">Type DELETE to confirm</label>
                <input
                  id="close-confirm"
                  className="input mt-1.5 font-mono text-xs uppercase"
                  value={confirmText}
                  onChange={(event) => setConfirmText(event.target.value.toUpperCase())}
                  placeholder="DELETE"
                />
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={closeAccount}
                disabled={deleting || confirmText !== 'DELETE' || (snapshot.account.passwordSet && !password)}
                className="btn-ghost flex-1 justify-center border-coral/30 text-coral"
              >
                {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                Close account
              </button>
              <button type="button" onClick={() => setShowDelete(false)} className="btn-ghost">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
