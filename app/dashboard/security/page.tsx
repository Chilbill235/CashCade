'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  Download,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Trash2,
  X,
} from 'lucide-react';
import { useLive } from '@/components/live-provider';
import { formatCents } from '@/lib/format';
import { SecurityHeroBanner } from '@/components/security/SecurityHeroBanner';
import { SecurityTelemetryStrip } from '@/components/security/SecurityTelemetryStrip';
import {
  TwoStepDeviceApprovalCard,
  type PendingApproval,
} from '@/components/security/TwoStepDeviceApprovalCard';
import { AuthenticatorTwoFactorCard } from '@/components/security/AuthenticatorTwoFactorCard';
import { TelegramVerificationCard } from '@/components/security/TelegramVerificationCard';
import {
  PasswordAndSessionsColumn,
  type SessionItem,
} from '@/components/security/PasswordAndSessionsColumn';
import { SecurityAuditLogCard, type AuditEvent } from '@/components/security/SecurityAuditLogCard';

type SecurityOverview = {
  totpEnabled: boolean;
  totpPending: boolean;
  totpConfirmedAt: string | null;
  backupCodesRemaining: number;
  phoneNumber: string | null;
  phoneVerified: boolean;
  phoneVerifiedAt: string | null;
  telegramChatId: string | null;
  telegramUsername: string | null;
  telegramVerified: boolean;
  telegramVerifiedAt: string | null;
};

type Stats = { logins: number; failed: number; revocations: number };

export default function SecurityPage() {
  const router = useRouter();
  const { snapshot, toast } = useLive();
  const [events, setEvents] = useState<AuditEvent[] | null>(null);
  const [stats, setStats] = useState<Stats>({ logins: 0, failed: 0, revocations: 0 });
  const [overview, setOverview] = useState<SecurityOverview | null>(null);
  const [sessions, setSessions] = useState<SessionItem[] | null>(null);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [approvals, setApprovals] = useState<PendingApproval[]>([]);
  const [pushDevices, setPushDevices] = useState<number | null>(null);
  const [loginApprovalEnabled, setLoginApprovalEnabled] = useState(true);
  const [pushMasterEnabled, setPushMasterEnabled] = useState(true);
  const [prefsLoaded, setPrefsLoaded] = useState(false);
  const [approvalBusy, setApprovalBusy] = useState(false);
  const [highlightHistory, setHighlightHistory] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const highlightTimer = useRef<number | null>(null);

  const loadSecurity = useCallback(async () => {
    const response = await fetch('/api/security', { cache: 'no-store' }).catch(() => null);
    if (!response?.ok) return;
    const data = await response.json().catch(() => null);
    if (!data) return;
    setEvents(data.events ?? []);
    setStats(data.stats ?? { logins: 0, failed: 0, revocations: 0 });
    setOverview(data.security ?? null);
  }, []);

  const loadSessions = useCallback(async () => {
    const response = await fetch('/api/auth/sessions', { cache: 'no-store' }).catch(() => null);
    if (response?.ok) {
      const data = await response.json().catch(() => null);
      setSessions(data?.sessions ?? []);
    } else {
      setSessions((prev) => prev ?? []);
    }
    setSessionsLoading(false);
  }, []);

  const loadApprovals = useCallback(async () => {
    const response = await fetch('/api/auth/approvals', { cache: 'no-store' }).catch(() => null);
    if (!response?.ok) return;
    const data = await response.json().catch(() => null);
    if (data) setApprovals(data.approvals ?? []);
  }, []);

  const loadPush = useCallback(async () => {
    const [pushRes, prefsRes] = await Promise.all([
      fetch('/api/push/subscribe', { cache: 'no-store' }).catch(() => null),
      fetch('/api/prefs', { cache: 'no-store' }).catch(() => null),
    ]);
    if (pushRes?.ok) {
      const data = await pushRes.json().catch(() => null);
      if (data) setPushDevices(Number(data.subscriptions ?? 0));
    }
    if (prefsRes?.ok) {
      const data = await prefsRes.json().catch(() => null);
      if (data?.prefs) {
        setLoginApprovalEnabled(Boolean(data.prefs.loginApprovalEnabled));
        setPushMasterEnabled(Boolean(data.prefs.pushEnabled));
        setPrefsLoaded(true);
      }
    }
  }, []);

  useEffect(() => {
    void loadSecurity();
    void loadSessions();
    void loadApprovals();
    void loadPush();

    let active = true;
    const timer = window.setInterval(() => {
      if (active && document.visibilityState === 'visible') void loadApprovals();
    }, 8_000);
    const onApproval = () => {
      void loadApprovals();
      void loadPush();
    };
    const onPrefs = () => {
      void loadPush();
    };
    window.addEventListener('cashcade:approval', onApproval);
    window.addEventListener('cashcade:prefs-changed', onPrefs);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener('cashcade:approval', onApproval);
      window.removeEventListener('cashcade:prefs-changed', onPrefs);
      if (highlightTimer.current) window.clearTimeout(highlightTimer.current);
    };
  }, [loadSecurity, loadSessions, loadApprovals, loadPush]);

  function jumpTo(id: string) {
    if (id === 'security-history') {
      setHighlightHistory(true);
      if (highlightTimer.current) window.clearTimeout(highlightTimer.current);
      highlightTimer.current = window.setTimeout(() => setHighlightHistory(false), 2300);
    }
    const target = document.getElementById(id);
    if (!target) return;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (id === 'security-history') {
      window.history.replaceState(null, '', '#security-history');
    }
  }

  async function toggleApproval(next: boolean) {
    setApprovalBusy(true);
    const previous = loginApprovalEnabled;
    setLoginApprovalEnabled(next);
    try {
      const response = await fetch('/api/prefs', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ loginApprovalEnabled: next }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setLoginApprovalEnabled(previous);
        toast(data?.error ?? 'Could not save two-step sign-in.', 'error');
        return;
      }
      if (data?.prefs) {
        setLoginApprovalEnabled(Boolean(data.prefs.loginApprovalEnabled));
        setPushMasterEnabled(Boolean(data.prefs.pushEnabled));
      }
      toast(
        next
          ? 'Two-step sign-in is on. New devices will wait for your approval.'
          : 'Two-step sign-in is off.',
        next ? 'success' : 'info',
      );
    } catch {
      setLoginApprovalEnabled(previous);
      toast('Network error. Please try again.', 'error');
    } finally {
      setApprovalBusy(false);
    }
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
    } catch {
      toast('Network error. Please try again.', 'error');
    } finally {
      setDeleting(false);
    }
  }

  const authenticatorEnabled = Boolean(overview?.totpEnabled);
  const telegramVerified = Boolean(overview?.telegramVerified || overview?.phoneVerified);
  const activeDevices = sessions === null ? null : sessions.length;

  return (
    <div className="mx-auto max-w-6xl space-y-5 overflow-x-hidden px-3.5 py-4 sm:space-y-6 sm:px-6 sm:py-6">
      <SecurityHeroBanner
        authenticatorEnabled={authenticatorEnabled}
        telegramVerified={telegramVerified}
        deviceApprovalEnabled={prefsLoaded ? loginApprovalEnabled : false}
        onJump={jumpTo}
      />

      <SecurityTelemetryStrip
        logins={stats.logins}
        failed={stats.failed}
        revocations={stats.revocations}
        activeDevices={activeDevices}
        pushDevices={pushDevices}
      />

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left column (7 cols): Two-step sign-in, authenticator 2FA, Telegram verification */}
        <div className="space-y-5 lg:col-span-7">
          <TwoStepDeviceApprovalCard
            enabled={prefsLoaded ? loginApprovalEnabled : false}
            busy={approvalBusy}
            onToggle={(value) => void toggleApproval(value)}
            sessionsCount={activeDevices}
            pushDevices={pushDevices}
            pushMasterEnabled={pushMasterEnabled}
            approvals={approvals}
            onResolved={(id) => {
              setApprovals((prev) => prev.filter((item) => item.id !== id));
              void loadSecurity();
              void loadSessions();
              void loadApprovals();
            }}
            onJumpHistory={() => jumpTo('security-history')}
          />

          <AuthenticatorTwoFactorCard
            overview={
              overview ?? {
                totpEnabled: false,
                totpPending: false,
                totpConfirmedAt: null,
                backupCodesRemaining: 0,
              }
            }
            onRefresh={loadSecurity}
          />

          <TelegramVerificationCard
            overview={
              overview
                ? {
                    telegramChatId: overview.telegramChatId,
                    telegramUsername: overview.telegramUsername,
                    telegramVerified: Boolean(overview.telegramVerified || overview.phoneVerified),
                    telegramVerifiedAt: overview.telegramVerifiedAt ?? overview.phoneVerifiedAt,
                  }
                : null
            }
            onRefresh={loadSecurity}
          />
        </div>

        {/* Right column (5 cols): Email & password, active sessions, session security */}
        <div className="space-y-5 lg:col-span-5">
          <PasswordAndSessionsColumn
            email={snapshot.account.email}
            passwordSet={snapshot.account.passwordSet}
            onPasswordSet={async () => {
              await loadSecurity();
              await loadSessions();
            }}
            sessions={sessions}
            sessionsLoading={sessionsLoading}
            onReloadSessions={loadSessions}
            onReloadSecurity={loadSecurity}
          />
        </div>
      </div>

      <SecurityAuditLogCard events={events} highlight={highlightHistory} />

      {/* Account data export & closure */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/[0.08] bg-[#0E1117] p-5">
          <h2 className="text-[15px] font-bold tracking-tight text-white">Export your data</h2>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Download a machine-readable copy of your account, or spreadsheets for your own records.
          </p>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            <a
              href="/api/account/export"
              download
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-[11px] font-semibold text-slate-200 transition hover:border-emerald-500/30 hover:text-emerald-300"
            >
              <FileJson className="h-3.5 w-3.5" /> Account JSON
            </a>
            <a
              href="/api/export?type=ledger"
              download
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-[11px] font-semibold text-slate-200 transition hover:border-emerald-500/30 hover:text-emerald-300"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" /> Ledger CSV
            </a>
            <a
              href="/api/export?type=withdrawals"
              download
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 text-[11px] font-semibold text-slate-200 transition hover:border-emerald-500/30 hover:text-emerald-300"
            >
              <Download className="h-3.5 w-3.5" /> Withdrawals CSV
            </a>
          </div>
        </div>

        <div className="rounded-2xl border border-rose-500/20 bg-[#0E1117] p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-bold tracking-tight text-white">
            <AlertTriangle className="h-4 w-4 text-rose-400" /> Close account
          </h2>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Permanent: sign-in is disabled, sessions are revoked and the account is archived. Your current balance is{' '}
            {formatCents(snapshot.balanceCents)}.
          </p>
          <button
            type="button"
            onClick={() => setShowDelete(true)}
            className="mt-3 inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/[0.06] px-3.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/12"
          >
            <Trash2 className="h-3.5 w-3.5" /> Request closure
          </button>
        </div>
      </div>

      {showDelete && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label="Close account"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowDelete(false);
          }}
        >
          <div className="max-h-[calc(100dvh_-_2rem)] w-full max-w-sm animate-pop-in overflow-y-auto rounded-2xl border border-white/10 bg-[#0B0E14] p-5">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm font-semibold text-white">Close your account</p>
                <p className="mt-1 text-[11px] text-slate-500">This cannot be undone from the app.</p>
              </div>
              <button
                type="button"
                onClick={() => setShowDelete(false)}
                className="text-slate-500 hover:text-white"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {snapshot.balanceCents >= 1000 && (
              <p className="mt-3 rounded-xl border border-amber-500/25 bg-amber-500/[0.07] px-3 py-2 text-[11px] text-amber-300">
                Cash out your balance first — closing with $10 or more is blocked.
              </p>
            )}

            <div className="mt-4 space-y-3">
              {snapshot.account.passwordSet ? (
                <div>
                  <label className="text-[11px] font-semibold text-slate-300" htmlFor="close-password">
                    Password
                  </label>
                  <input
                    id="close-password"
                    type="password"
                    className="mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-[#090B10] px-3.5 text-sm text-white focus:border-rose-500/40 focus:outline-none"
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
                <label className="text-[11px] font-semibold text-slate-300" htmlFor="close-confirm">
                  Type DELETE to confirm
                </label>
                <input
                  id="close-confirm"
                  className="mt-1.5 h-11 w-full rounded-xl border border-white/10 bg-[#090B10] px-3.5 font-mono text-xs uppercase text-white focus:border-rose-500/40 focus:outline-none"
                  value={confirmText}
                  onChange={(event) => setConfirmText(event.target.value.toUpperCase())}
                  placeholder="DELETE"
                />
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => void closeAccount()}
                disabled={deleting || confirmText !== 'DELETE' || (snapshot.account.passwordSet && !password)}
                className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/[0.08] px-3 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/15 disabled:opacity-50"
              >
                {deleting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                Close account
              </button>
              <button
                type="button"
                onClick={() => setShowDelete(false)}
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] px-4 text-xs font-semibold text-slate-300"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
