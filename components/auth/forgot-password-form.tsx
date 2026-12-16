'use client';

import Link from 'next/link';
import { useState } from 'react';
import { AlertTriangle, ArrowLeft, ArrowRight, CheckCircle2, Loader2, Mail, Send } from '@/components/icons';
import { getClientDevice } from '@/lib/device-client';

function withNext(path: string, nextPath?: string) {
  const clean = nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '';
  return clean ? `${path}${path.includes('?') ? '&' : '?'}next=${encodeURIComponent(clean)}` : path;
}

export function ForgotPasswordForm({ nextPath, initialEmail = '' }: { nextPath?: string; initialEmail?: string }) {
  const [email, setEmail] = useState(initialEmail);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: email.trim(),
          ...(nextPath ? { next: nextPath } : {}),
          device: getClientDevice(),
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not send the reset email. Please try again.');
        return;
      }
      setSent(true);
    } catch {
      setError('Network error. Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  }

  const loginHref = withNext('/login', nextPath);

  if (sent) {
    return (
      <div className="relative overflow-hidden rounded-[26px] border border-white/[0.09] bg-gradient-to-b from-ink-900/90 via-ink-900/75 to-ink-900/70 p-5 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_36px_100px_-50px_rgba(0,0,0,0.95)] backdrop-blur-xl animate-tab-in sm:p-6">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/60 to-transparent"
        />
        <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-mint-400/25 bg-mint-400/10 text-mint-300">
          <Mail className="h-6 w-6" />
        </div>
        <h2 className="h-display mt-4 text-center text-xl font-semibold text-white">Check your inbox</h2>
        <p className="mt-2 text-center text-[13px] leading-relaxed text-slate-400">
          If <span className="font-medium text-slate-200">{email.trim() || 'that email'}</span> has a Cashcade account, we
          sent a reset link. It works once and expires soon.
        </p>
        <div className="mt-4 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3 text-[11px] leading-relaxed text-slate-500">
          Can&apos;t find it? Check spam or promotions. The link opens a standalone reset page, then brings you back to
          sign in.
        </div>
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={(event) => void submit(event as unknown as React.FormEvent)}
            disabled={busy}
            className="btn-primary w-full py-3 text-sm"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {busy ? 'Sending again…' : 'Resend reset link'}
          </button>
          <Link href={loginHref} className="btn-ghost w-full py-2.5 text-sm">
            <ArrowLeft className="h-4 w-4" /> Back to sign in
          </Link>
        </div>
        {error && (
          <p role="alert" className="mt-3 flex items-start gap-2 rounded-2xl border border-coral/30 bg-coral/10 px-3.5 py-2.5 text-[12px] text-coral">
            <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-[26px] border border-white/[0.09] bg-gradient-to-b from-ink-900/90 via-ink-900/75 to-ink-900/70 p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_36px_100px_-50px_rgba(0,0,0,0.95)] backdrop-blur-xl animate-tab-in sm:p-5">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/60 to-transparent"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-20 h-40 w-40 rounded-full bg-mint-400/[0.07] blur-2xl"
      />
      <div className="relative flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-mint-400/20 bg-mint-400/10 text-mint-300">
          <Mail className="h-5 w-5" />
        </span>
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-mint-300">Password recovery</p>
          <h2 className="h-display mt-0.5 text-xl font-semibold text-white">Forgot your password?</h2>
          <p className="mt-1 text-[12px] leading-relaxed text-slate-400">
            Enter your account email and we&apos;ll send a secure one-time reset link.
          </p>
        </div>
      </div>

      <form onSubmit={submit} className="relative mt-5 space-y-3">
        <div>
          <label className="label" htmlFor="forgot-email">
            Account email
          </label>
          <div className="relative mt-1.5">
            <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              id="forgot-email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoFocus
              required
              maxLength={200}
              className="input input-auth"
              placeholder="you@example.com"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
            />
          </div>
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

        <button type="submit" disabled={busy || !email.trim()} className="btn-primary w-full py-3.5 text-[15px]" aria-busy={busy}>
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" /> Sending reset link…
            </>
          ) : (
            <>
              Send reset link <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      <div className="relative mt-4 flex items-center gap-3" aria-hidden="true">
        <span className="h-px flex-1 bg-white/[0.08]" />
        <CheckCircle2 className="h-3.5 w-3.5 text-mint-400/60" />
        <span className="h-px flex-1 bg-white/[0.08]" />
      </div>

      <Link
        href={loginHref}
        className="relative mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 text-[13px] font-medium text-slate-300 transition hover:border-white/15 hover:bg-white/[0.05] hover:text-white"
      >
        <ArrowLeft className="h-4 w-4" /> Back to sign in
      </Link>

      <p className="relative mt-3 text-center text-[11px] leading-relaxed text-slate-600">
        Remembered it? Return to the sign-in tab. The reset page returns you to the same tab with your email filled in.
      </p>
    </div>
  );
}
