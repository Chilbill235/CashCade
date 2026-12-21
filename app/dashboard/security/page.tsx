'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
import { PasskeyManager } from '@/components/security/PasskeyManager';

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
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [securityLoading, setSecurityLoading] = useState(true);
  const [securityError, setSecurityError] = useState<string | null>(null);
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
  const [mounted, setMounted] = useState(false);
  const highlightTimer = useRef<number | null>(null);

  useEffect(() => setMounted(true), []);

  // Lock page scroll while the close-account dialog is open and close on Escape.
  useEffect(() => {
    if (!showDelete) return;
    const root = document.documentElement;
    const previousRootOverflow = root.style.overflow;
    const previousBodyOverflow = document.body.style.overflow;
    root.style.overflow = 'hidden';
    document.body.style.overflow = 'hidden';
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setShowDelete(false);
    }
    window.addEventListener('keydown', onKey);
    return () => {
      root.style.overflow = previousRootOverflow;
      document.body.style.overflow = previousBodyOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [showDelete]);

  const loadSecurity = useCallback(async (options?: { silent?: boolean }) => {
    if (!options?.silent) setSecurityLoading(true);
    setSecurityError(null);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch('/api/security', { cache: 'no-store', signal: controller.signal });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        throw new Error(data?.error ?? 'Could not load security history.');
      }
      if (!data) throw new Error('The security response was empty.');
      setEvents(Array.isArray(data.events) ? data.events : []);
      setStats({
        logins: Number(data.stats?.logins ?? 0),
        failed: Number(data.stats?.failed ?? 0),
        revocations: Number(data.stats?.revocations ?? 0),
      });
      setOverview(data.security ?? null);
    } catch (error) {
      const aborted = error instanceof DOMException && error.name === 'AbortError';
      const network = error instanceof Error && /fetch|network/i.test(error.message);
      setSecurityError(
        aborted
          ? 'Security history timed out. Check your connection and try again.'
          : network
            ? 'Network error. Check your connection and try again.'
            : error instanceof Error
              ? error.message
              : 'Could not load security history.',
      );
    } finally {
      window.clearTimeout(timer);
      setSecurityLoading(false);
    }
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
    try {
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
        }
      }
    } finally {
      setPrefsLoaded(true);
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
    let lastResume = 0;
    const onResume = () => {
      if (!active || document.visibilityState !== 'visible') return;
      const now = Date.now();
      if (now - lastResume < 10_000) return;
      lastResume = now;
      void loadApprovals();
      void loadSecurity({ silent: true });
    };
    const onApproval = () => {
      void loadApprovals();
      void loadPush();
    };
    const onPrefs = () => {
      void loadPush();
    };
    document.addEventListener('visibilitychange', onResume);
    window.addEventListener('focus', onResume);
    window.addEventListener('online', onResume);
    window.addEventListener('cashcade:approval', onApproval);
    window.addEventListener('cashcade:prefs-changed', onPrefs);
    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onResume);
      window.removeEventListener('focus', onResume);
      window.removeEventListener('online', onResume);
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
    <div className="mx-auto w-full max-w-6xl min-w-0 space-y-4 sm:space-y-5">
      <SecurityHeroBanner
        loading={securityLoading || !prefsLoaded}
        authenticatorEnabled={authenticatorEnabled}
        telegramVerified={telegramVerified}
        deviceApprovalEnabled={prefsLoaded ? loginApprovalEnabled : false}
        onJump={jumpTo}
      />

      <SecurityTelemetryStrip
        loading={securityLoading}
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
            loading={!prefsLoaded}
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

          <PasskeyManager />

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

      <SecurityAuditLogCard
        events={events}
        loading={securityLoading}
        error={securityError}
        onRetry={() => void loadSecurity()}
        highlight={highlightHistory}
      />

      {/* Account data export & closure */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="flex h-full flex-col rounded-2xl border border-white/[0.08] bg-[#0E1117] p-5">
          <h2 className="text-[15px] font-bold tracking-tight text-white">Export your data</h2>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Download a machine-readable copy of your account, or spreadsheets for your own records.
          </p>
          <div className="mt-auto grid gap-2 pt-4 sm:grid-cols-3">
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

        <div className="flex h-full flex-col rounded-2xl border border-rose-500/20 bg-[#0E1117] p-5">
          <h2 className="flex items-center gap-2 text-[15px] font-bold tracking-tight text-white">
            <AlertTriangle className="h-4 w-4 text-rose-400" /> Close account
          </h2>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Permanent: sign-in is disabled, sessions are revoked and the account is archived. Your current balance is{' '}
            {formatCents(snapshot.balanceCents)}.
          </p>
          <div className="mt-auto pt-4">
            <button
              type="button"
              onClick={() => setShowDelete(true)}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/[0.06] px-3.5 text-xs font-semibold text-rose-300 transition hover:bg-rose-500/12 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50 sm:w-auto"
            >
              <Trash2 className="h-3.5 w-3.5" /> Request closure
            </button>
          </div>
        </div>
      </div>

      {showDelete &&
        mounted &&
        createPortal(
          <div
            className="fixed inset-0 z-[120] flex items-center justify-center overflow-hidden p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Close account"
          >
            <button
              type="button"
              aria-label="Close close account dialog"
              tabIndex={-1}
              onClick={() => setShowDelete(false)}
              className="verify-modal-backdrop absolute inset-0 cursor-default bg-black/75 backdrop-blur-sm"
            />
            <div className="verify-modal-card relative z-10 flex max-h-[calc(100dvh_-_1.5rem)] w-full max-w-sm flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0B0E14] shadow-[0_30px_90px_-20px_rgba(0,0,0,1)] sm:max-h-[min(90dvh,calc(100dvh_-_2rem))]">
              <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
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
          </div>,
          document.body,
        )}
    </div>
  );
}
