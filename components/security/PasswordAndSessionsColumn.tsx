'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LogOut,
  Monitor,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { LiveTime } from '@/components/ui/live-time';
import { useLive } from '@/components/live-provider';
import { getClientDevice } from '@/lib/device-client';

export type SessionItem = {
  id: string;
  label: string;
  ip: string;
  platform: string | null;
  timezone: string | null;
  deviceId: string | null;
  fingerprint: string | null;
  current: boolean;
  lastSeenAt: string;
  createdAt: string;
};

type Props = {
  email: string;
  passwordSet: boolean;
  onPasswordSet?: () => Promise<void> | void;
  sessions: SessionItem[] | null;
  sessionsLoading: boolean;
  onReloadSessions: () => Promise<void> | void;
  onReloadSecurity: () => Promise<void> | void;
};

function strengthScore(value: string): number {
  if (!value) return 0;
  let score = 0;
  if (value.length >= 8) score += 1;
  if (/[a-z]/.test(value) && /[A-Z]/.test(value)) score += 1;
  if (/\d/.test(value)) score += 1;
  if (/[^A-Za-z0-9]/.test(value)) score += 1;
  return score;
}

const STRENGTH_LABELS = ['Weak', 'Weak', 'Fair', 'Strong', 'Very Strong'];
const STRENGTH_COLORS = ['bg-slate-700', 'bg-rose-500', 'bg-amber-400', 'bg-emerald-400', 'bg-teal-300'];

export function PasswordAndSessionsColumn({
  email,
  passwordSet,
  onPasswordSet,
  sessions,
  sessionsLoading,
  onReloadSessions,
  onReloadSecurity,
}: Props) {
  const router = useRouter();
  const { toast } = useLive();
  const [passwords, setPasswords] = useState({ current: '', next: '', confirm: '' });
  const [show, setShow] = useState({ current: false, next: false, confirm: false });
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState<string | null>(null);

  const score = strengthScore(passwords.next);
  const matchState = !passwords.confirm ? 'idle' : passwords.next === passwords.confirm ? 'match' : 'mismatch';

  async function changePassword(event: React.FormEvent) {
    event.preventDefault();
    const firstPassword = !passwordSet;
    if (passwords.next.length < 8) {
      toast('New password must be at least 8 characters.', 'error');
      return;
    }
    if (passwords.next !== passwords.confirm) {
      toast('New passwords do not match.', 'error');
      return;
    }
    if (!firstPassword && !passwords.current) {
      toast('Enter your current password.', 'error');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          ...(firstPassword
            ? { nextPassword: passwords.next }
            : { currentPassword: passwords.current, nextPassword: passwords.next }),
          device: getClientDevice(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not change your password.', 'error');
        return;
      }
      setPasswords({ current: '', next: '', confirm: '' });
      setShow({ current: false, next: false, confirm: false });
      if (firstPassword) {
        toast('Password saved — you can sign in with your email now.', 'success', 'Account secured');
        await onPasswordSet?.();
        return;
      }
      toast('Password changed. All sessions were revoked — sign in again with the new password.', 'success');
      window.setTimeout(() => {
        router.push('/login');
        router.refresh();
      }, 900);
    } catch {
      toast('Network error. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  }

  async function revoke(sessionId: string) {
    setRevoking(sessionId);
    try {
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
      toast('Session revoked.', 'success');
      await onReloadSessions();
      await onReloadSecurity();
    } catch {
      toast('Network error. Please try again.', 'error');
    } finally {
      setRevoking(null);
    }
  }

  async function revokeOthers() {
    setRevoking('others');
    try {
      const response = await fetch('/api/auth/sessions', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        toast(data?.error ?? 'Could not sign out the other sessions.', 'error');
        return;
      }
      toast('All other sessions signed out.', 'success');
      await onReloadSessions();
      await onReloadSecurity();
    } catch {
      toast('Network error. Please try again.', 'error');
    } finally {
      setRevoking(null);
    }
  }

  const sessionList = sessions ?? [];
  const passwordBadge = passwordSet
    ? {
        label: 'Password sign-in enabled',
        tone: 'border-emerald-500/30 bg-emerald-500/12 text-emerald-300',
        dot: 'bg-emerald-400',
      }
    : {
        label: 'Google sign-in only',
        tone: 'border-sky-500/30 bg-sky-500/10 text-sky-300',
        dot: 'bg-sky-400',
      };

  return (
    <>
      {/* Card 4: Email & Change password */}
      <div id="security-password" className="scroll-mt-24 rounded-2xl border border-white/[0.08] bg-[#0E1117] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)]">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-500/25 bg-emerald-500/10 text-emerald-300">
              <KeyRound className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h2 className="text-[15px] font-bold tracking-tight text-white">Email &amp; password</h2>
              <p className="mt-0.5 truncate text-[11px] text-slate-400">{email}</p>
            </div>
          </div>
          <span
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-1 text-[10px] font-bold ${passwordBadge.tone}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${passwordBadge.dot}`} /> {passwordBadge.label}
          </span>
        </div>

        <p className="mt-4 text-[13px] font-semibold text-white">{passwordSet ? 'Change password' : 'Create a password'}</p>
        <p className="mt-2 rounded-lg border border-amber-500/20 bg-amber-500/[0.07] px-3 py-2 text-[11px] leading-relaxed text-amber-300/90">
          {passwordSet
            ? 'Changing your password revokes every active session, including this one.'
            : 'You signed up with Google, so there is no password yet. Add one to sign in with your email too — Google sign-in keeps working.'}
        </p>

        <form onSubmit={changePassword} className="mt-4 space-y-3">
          {passwordSet && (
            <PasswordField
              id="current-password"
              label="Current password"
              value={passwords.current}
              visible={show.current}
              onToggle={() => setShow((prev) => ({ ...prev, current: !prev.current }))}
              onChange={(value) => setPasswords((prev) => ({ ...prev, current: value }))}
              autoComplete="current-password"
            />
          )}

          <div>
            <PasswordField
              id="new-password"
              label="New password"
              value={passwords.next}
              visible={show.next}
              onToggle={() => setShow((prev) => ({ ...prev, next: !prev.next }))}
              onChange={(value) => setPasswords((prev) => ({ ...prev, next: value }))}
              autoComplete="new-password"
            />
            <div className="mt-2 flex items-center gap-2">
              <div className="grid flex-1 grid-cols-4 gap-1.5">
                {[0, 1, 2, 3].map((segment) => (
                  <span
                    key={segment}
                    className={`h-1.5 rounded-full transition-colors ${
                      score > segment ? STRENGTH_COLORS[score] : 'bg-white/[0.08]'
                    }`}
                  />
                ))}
              </div>
              <span className="w-20 shrink-0 text-right text-[10px] font-semibold text-slate-400">
                {passwords.next ? STRENGTH_LABELS[score] : '—'}
              </span>
            </div>
          </div>

          <div>
            <PasswordField
              id="confirm-password"
              label="Confirm new password"
              value={passwords.confirm}
              visible={show.confirm}
              onToggle={() => setShow((prev) => ({ ...prev, confirm: !prev.confirm }))}
              onChange={(value) => setPasswords((prev) => ({ ...prev, confirm: value }))}
              autoComplete="new-password"
            />
            {matchState !== 'idle' && (
              <p
                className={`mt-1.5 flex items-center gap-1 text-[10.5px] font-medium ${
                  matchState === 'match' ? 'text-emerald-300' : 'text-rose-300'
                }`}
              >
                {matchState === 'match' ? <Check className="h-3 w-3" /> : null}
                {matchState === 'match' ? 'Passwords match' : 'Passwords do not match'}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#161C27] px-4 text-sm font-semibold text-white transition hover:border-emerald-500/40 hover:bg-emerald-500/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
            {passwordSet ? 'Update Password' : 'Save Password'}
          </button>
        </form>
      </div>

      {/* Card 5: Active sessions */}
      <div id="active-sessions" className="scroll-mt-24 rounded-2xl border border-white/[0.08] bg-[#0E1117] p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-[15px] font-bold tracking-tight text-white">Active sessions</h2>
            <span className="num rounded-full border border-white/[0.08] bg-white/[0.03] px-2 py-0.5 text-[10px] font-semibold tabular-nums text-slate-300">
              {sessions === null ? '—' : sessionList.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => void revokeOthers()}
            disabled={revoking !== null || sessionList.length <= 1}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-400 transition hover:bg-rose-500/10 hover:text-rose-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400/50 disabled:cursor-not-allowed disabled:opacity-35"
          >
            {revoking === 'others' && <Loader2 className="h-3 w-3 animate-spin" />}
            Sign out others
          </button>
        </div>

        <div className="mt-3 space-y-2.5">
          {sessionsLoading ? (
            <div className="flex items-center gap-2 py-5 text-xs text-slate-500">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading sessions…
            </div>
          ) : sessionList.length === 0 ? (
            <p className="py-4 text-xs text-slate-500">No active sessions found.</p>
          ) : (
            sessionList.map((session) => {
              const mobile = /mobile|android|iphone|ipad|ios/i.test(
                `${session.platform ?? ''} ${session.label} ${session.fingerprint ?? ''}`,
              );
              const DeviceIcon = mobile ? Smartphone : Monitor;
              return (
                <div key={session.id} className="rounded-xl border border-white/[0.07] bg-[#131720] p-3.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <DeviceIcon className="h-4 w-4 shrink-0 text-slate-400" />
                      <p className="min-w-0 truncate text-xs font-semibold text-white">{session.label}</p>
                    </div>
                    {session.current ? (
                      <span className="shrink-0 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                        This device
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void revoke(session.id)}
                        disabled={revoking !== null}
                        className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/[0.06] px-2.5 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/12 disabled:opacity-50"
                      >
                        {revoking === session.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <LogOut className="h-3 w-3" />}
                        Revoke
                      </button>
                    )}
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-400 break-words">
                    <span className="tabular-nums text-slate-300">{session.ip}</span> · <LiveTime iso={session.lastSeenAt} />
                    {session.timezone ? ` · ${session.timezone}` : ''}
                  </p>
                  {(session.deviceId || session.fingerprint) && (
                    <p className="mt-1 truncate font-mono text-[11px] text-slate-500">
                      {session.deviceId ? `UUID ${session.deviceId}` : ''}
                      {session.deviceId && session.fingerprint ? ' · ' : ''}
                      {session.fingerprint ? `fp ${session.fingerprint.slice(0, 20)}…` : ''}
                    </p>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Card 6: Session security */}
      <div className="space-y-2.5 rounded-2xl border border-white/[0.06] bg-[#0B0E14] p-4">
        <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
          <ShieldCheck className="h-4 w-4 text-emerald-400" />
          Session security
        </p>
        <ul className="space-y-2 text-xs text-slate-400">
          {[
            'Opaque 256-bit session tokens, hashed at rest',
            'httpOnly + sameSite cookies, secure in production',
            '30-day expiry with sliding last-seen tracking',
            'Every login is logged with device, IP and audit trail',
            'Password change revokes all sessions instantly',
          ].map((item) => (
            <li key={item} className="flex items-start gap-2">
              <Check className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400/80" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

function PasswordField({
  id,
  label,
  value,
  visible,
  onToggle,
  onChange,
  autoComplete,
}: {
  id: string;
  label: string;
  value: string;
  visible: boolean;
  onToggle: () => void;
  onChange: (value: string) => void;
  autoComplete: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="text-[11px] font-semibold text-slate-300">
        {label}
      </label>
      <div className="relative mt-1.5">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          autoComplete={autoComplete}
          minLength={id === 'current-password' ? undefined : 8}
          required
          className="h-11 min-h-[44px] w-full rounded-xl border border-white/10 bg-[#090B10] pl-3.5 pr-11 text-sm text-white placeholder:text-slate-500 focus:border-emerald-500/50 focus:outline-none"
        />
        <button
          type="button"
          onClick={onToggle}
          aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
          className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
        >
          {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}
