'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Lock,
  ShieldCheck,
} from '@/components/icons';
import { getClientDevice } from '@/lib/device-client';

function withNext(path: string, nextPath?: string) {
  const clean = nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '';
  return clean ? `${path}${path.includes('?') ? '&' : '?'}next=${encodeURIComponent(clean)}` : path;
}

export function ResetPasswordForm({
  token,
  nextPath,
  emailHint,
  valid,
  invalidReason,
}: {
  token: string;
  nextPath?: string;
  emailHint?: string | null;
  valid: boolean;
  invalidReason?: 'missing' | 'expired' | 'used' | null;
}) {
  const router = useRouter();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const forgotHref = withNext('/forgot-password', nextPath);
  const loginHref = withNext('/login', nextPath);

  if (!valid) {
    return (
      <div className="relative overflow-hidden rounded-[26px] border border-coral/25 bg-gradient-to-b from-ink-900/90 via-ink-900/75 to-ink-900/70 p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_36px_100px_-50px_rgba(0,0,0,0.95)] backdrop-blur-xl animate-tab-in sm:p-6">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-coral/25 bg-coral/10 text-coral">
          <AlertTriangle className="h-6 w-6" />
        </div>
        <h2 className="h-display mt-4 text-center text-xl font-semibold text-white">This link can&apos;t be used</h2>
        <p className="mt-2 text-center text-[13px] leading-relaxed text-slate-400">
          {invalidReason === 'expired'
            ? 'Your reset link expired. Request a new one and use it right away.'
            : invalidReason === 'used'
              ? 'This reset link was already used. If you did not finish, request a new one.'
              : 'This reset link is invalid or was replaced by a newer one.'}
        </p>
        <div className="mt-5 flex flex-col gap-2">
          <Link href={forgotHref} className="btn-primary w-full py-3 text-sm">
            <KeyRound className="h-4 w-4" /> Request a new link
          </Link>
          <Link href={loginHref} className="btn-ghost w-full py-2.5 text-sm">
            <ArrowLeft className="h-4 w-4" /> Back to sign in
          </Link>
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <div className="relative overflow-hidden rounded-[26px] border border-mint-400/25 bg-gradient-to-b from-ink-900/90 via-ink-900/75 to-ink-900/70 p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_36px_100px_-50px_rgba(0,0,0,0.95)] backdrop-blur-xl animate-tab-in sm:p-6">
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-mint-400/25 bg-mint-400/10 text-mint-300">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h2 className="h-display mt-4 text-center text-xl font-semibold text-white">Password updated</h2>
        <p className="mt-2 text-center text-[13px] leading-relaxed text-slate-400">
          All old sessions are signed out. Taking you back to sign in with your new password…
        </p>
        <Link href={loginHref} className="btn-primary mt-5 w-full py-3 text-sm">
          Go to sign in <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  const strongEnough = password.length >= 8;
  const matches = password.length > 0 && password === confirm;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!strongEnough) {
      setError('Use at least 8 characters for your new password.');
      return;
    }
    if (!matches) {
      setError('The two passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, password, device: getClientDevice() }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not reset the password. Request a new link.');
        if (data?.code === 'invalid_reset_token') {
          router.replace(forgotHref);
        }
        return;
      }
      setDone(true);
      const params = new URLSearchParams({ reset: 'success', tab: 'login' });
      if (typeof data.email === 'string' && data.email) params.set('email', data.email);
      if (nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//')) params.set('next', nextPath);
      window.setTimeout(() => {
        router.replace(`/login?${params.toString()}`);
        router.refresh();
      }, 900);
    } catch {
      setError('Network error. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative overflow-hidden rounded-[26px] border border-white/[0.09] bg-gradient-to-b from-ink-900/90 via-ink-900/75 to-ink-900/70 p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_36px_100px_-50px_rgba(0,0,0,0.95)] backdrop-blur-xl animate-tab-in sm:p-5">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/60 to-transparent"
      />
      <div className="relative flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-mint-400/20 bg-mint-400/10 text-mint-300">
          <ShieldCheck className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-mint-300">Secure reset</p>
          <h2 className="h-display mt-0.5 text-xl font-semibold text-white">Choose a new password</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
            {emailHint ? (
              <>
                For <span className="font-medium text-slate-200">{emailHint}</span>. This link works once.
              </>
            ) : (
              'This link works once. All old sessions will be signed out.'
            )}
          </p>
        </div>
      </div>

      <form onSubmit={submit} className="relative mt-5 space-y-3">
        <div>
          <label className="label" htmlFor="reset-password">
            New password
          </label>
          <div className="relative mt-1.5">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              id="reset-password"
              type={showPassword ? 'text' : 'password'}
              className="input input-auth pr-11"
              placeholder="At least 8 characters"
              autoComplete="new-password"
              autoFocus
              required
              minLength={8}
              maxLength={200}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-1.5 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-300"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <div>
          <label className="label" htmlFor="reset-confirm">
            Confirm new password
          </label>
          <div className="relative mt-1.5">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              id="reset-confirm"
              type={showPassword ? 'text' : 'password'}
              className="input input-auth"
              placeholder="Type it again"
              autoComplete="new-password"
              required
              minLength={8}
              maxLength={200}
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
          <span className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 transition ${strongEnough ? 'border-mint-400/25 bg-mint-400/[0.07] text-mint-300' : 'border-white/[0.06] bg-white/[0.02] text-slate-500'}`}>
            <Check className="h-3 w-3" /> 8+ characters
          </span>
          <span className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 transition ${matches ? 'border-mint-400/25 bg-mint-400/[0.07] text-mint-300' : 'border-white/[0.06] bg-white/[0.02] text-slate-500'}`}>
            <Check className="h-3 w-3" /> Passwords match
          </span>
        </div>

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl border border-coral/30 bg-coral/10 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-coral"
          >
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <button type="submit" disabled={busy} className="btn-primary w-full py-3.5 text-[15px]" aria-busy={busy}>
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Updating password…
            </>
          ) : (
            <>
              Set new password <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      <div className="relative mt-4 flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <Link href={loginHref} className="inline-flex items-center gap-1.5 text-slate-400 transition hover:text-white">
          <ArrowLeft className="h-3.5 w-3.5" /> Back to sign in
        </Link>
        <Link href={forgotHref} className="font-medium text-mint-300 hover:text-mint-200">
          Request a new link
        </Link>
      </div>
    </div>
  );
}
