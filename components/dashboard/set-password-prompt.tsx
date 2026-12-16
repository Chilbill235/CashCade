'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  MailCheck,
  ShieldCheck,
  X,
} from '@/components/icons';
import { useLive } from '@/components/live-provider';

const STRENGTH_LABELS = ['Too short', 'Weak', 'Okay', 'Good', 'Strong'] as const;

const RULES = [
  { key: 'length', label: '8+ characters', test: (value: string) => value.length >= 8 },
  { key: 'case', label: 'Upper & lowercase', test: (value: string) => /[a-z]/.test(value) && /[A-Z]/.test(value) },
  { key: 'digit', label: 'A number', test: (value: string) => /\d/.test(value) },
  { key: 'symbol', label: 'A symbol', test: (value: string) => /[^A-Za-z0-9]/.test(value) },
] as const;

/**
 * Google sign-ups start with no password of their own. This is a full-screen
 * prompt — asked once, right where they land — so the account is not tied to a
 * single sign-in method. The password is written to Postgres by
 * /api/auth/password, and since `passwordSet` comes back in the live snapshot
 * the overlay closes itself as soon as the database has it.
 */
export function SetPasswordPrompt() {
  const { snapshot, refresh, toast } = useLive();
  const [mounted, setMounted] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const needsPassword = !snapshot.account.passwordSet && !hidden;

  const strength = useMemo(() => {
    if (password.length < 8) return 0;
    let score = 1;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
    if (/\d/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;
    if (password.length >= 14) score += 1;
    return Math.min(4, score);
  }, [password]);

  useEffect(() => setMounted(true), []);

  // Lock the page behind the overlay, focus the first field, and let Escape
  // dismiss it the same way the "Later" button does.
  useEffect(() => {
    if (!needsPassword) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusTimer = setTimeout(() => inputRef.current?.focus(), 120);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setHidden(true);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      clearTimeout(focusTimer);
      window.removeEventListener('keydown', onKey);
    };
  }, [needsPassword]);

  if (!needsPassword || !mounted) return null;

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError('Use at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Those passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/auth/password', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nextPassword: password }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not set your password. Try again.');
        return;
      }
      setSaved(true);
      setPassword('');
      setConfirm('');
      toast('Password saved — you can sign in with your email too.', 'success', 'Account secured');
      // Let the confirmation panel land before the snapshot flips and this
      // overlay unmounts.
      setTimeout(() => void refresh(), 1600);
      setTimeout(() => setHidden(true), 4200);
    } catch {
      setError('Network error. Check your connection and retry.');
    } finally {
      setBusy(false);
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center overflow-y-auto overscroll-contain bg-ink-950/80 p-3 backdrop-blur-md sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="set-password-title"
    >
      <div className="relative my-auto w-full max-w-[27rem] animate-pop-in overflow-hidden rounded-[26px] border border-white/10 bg-ink-900 shadow-[0_60px_160px_-60px_rgba(0,0,0,0.98)] ring-1 ring-black/40">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-br from-plum-500/25 via-mint-400/10 to-transparent"
          aria-hidden="true"
        />

        <div className="relative px-5 pb-5 pt-5 sm:px-6 sm:pb-6 sm:pt-6">
          <div className="flex items-start justify-between gap-3">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl border border-plum-500/30 bg-plum-500/15 text-plum-200">
              <KeyRound className="h-5 w-5" />
            </span>
            <button
              type="button"
              onClick={() => setHidden(true)}
              aria-label="Close and do this later"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <h2 id="set-password-title" className="h-display mt-4 text-xl font-semibold text-white">
            Set an account password
          </h2>
          <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
            You signed up with Google. Add a password so you can still get into your account — and reach your balance —
            if Google sign-in is unavailable.
          </p>
          <p className="mt-2 flex items-center gap-1.5 text-[11px] text-slate-500">
            <MailCheck className="h-3.5 w-3.5 shrink-0 text-mint-300" />
            <span className="truncate">{snapshot.account.email}</span>
          </p>

          {saved ? (
            <div className="mt-5 rounded-2xl border border-mint-400/30 bg-mint-400/[0.08] px-4 py-5 text-center">
              <CheckCircle2 className="mx-auto h-8 w-8 text-mint-300" />
              <p className="mt-2 text-sm font-semibold text-white">Password saved</p>
              <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                Stored on your account. Sign in with your email or keep using Google — both work now.
              </p>
            </div>
          ) : (
            <form onSubmit={submit} className="mt-4 space-y-3">
              <div>
                <label className="label" htmlFor="set-password-new">
                  New password
                </label>
                <div className="relative mt-1.5">
                  <input
                    ref={inputRef}
                    id="set-password-new"
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    className="input input-auth pr-11"
                    placeholder="Enter a password"
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={200}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShow((value) => !value)}
                    aria-label={show ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-300"
                  >
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="label" htmlFor="set-password-confirm">
                  Confirm password
                </label>
                <input
                  id="set-password-confirm"
                  type={show ? 'text' : 'password'}
                  value={confirm}
                  onChange={(event) => setConfirm(event.target.value)}
                  className="input input-auth mt-1.5"
                  placeholder="Type it again"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={200}
                  required
                />
                {confirm.length > 0 && confirm !== password && (
                  <p className="mt-1 text-[10px] text-gold">Passwords do not match yet.</p>
                )}
              </div>

              <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-3">
                <div className="flex items-center gap-1.5">
                  {[0, 1, 2, 3].map((index) => (
                    <span
                      key={index}
                      className={`h-1 flex-1 rounded-full transition-colors ${
                        password.length >= 8 && strength > index
                          ? index < 2
                            ? 'bg-gold'
                            : 'bg-mint-400'
                          : 'bg-white/[0.08]'
                      }`}
                    />
                  ))}
                  <span className="ml-1 w-14 text-right text-[10px] font-medium text-slate-400">
                    {password ? STRENGTH_LABELS[strength] : '—'}
                  </span>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                  {RULES.map((rule) => {
                    const met = rule.test(password);
                    return (
                      <span
                        key={rule.key}
                        className={`flex items-center gap-1.5 text-[10px] transition-colors ${
                          met ? 'text-mint-300' : 'text-slate-500'
                        }`}
                      >
                        <span
                          className={`grid h-3.5 w-3.5 shrink-0 place-items-center rounded-full ${
                            met ? 'bg-mint-400/20' : 'bg-white/[0.06]'
                          }`}
                        >
                          <Check className={`h-2.5 w-2.5 ${met ? 'text-mint-300' : 'text-slate-600'}`} />
                        </span>
                        {rule.label}
                      </span>
                    );
                  })}
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="rounded-xl border border-coral/30 bg-coral/10 px-3 py-2 text-[11px] leading-relaxed text-coral"
                >
                  {error}
                </p>
              )}

              <button type="submit" disabled={busy} className="btn-primary w-full justify-center py-3">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                {busy ? 'Saving…' : 'Save password'}
              </button>
              <button
                type="button"
                onClick={() => setHidden(true)}
                className="w-full rounded-xl py-1.5 text-[11px] font-medium text-slate-500 transition hover:text-slate-300"
              >
                Later
              </button>

              <p className="flex items-start gap-1.5 border-t border-white/[0.06] pt-3 text-[10px] leading-relaxed text-slate-600">
                <LockKeyhole className="mt-0.5 h-3 w-3 shrink-0" />
                Google sign-in keeps working. You can change this any time in Settings → Security.
              </p>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
