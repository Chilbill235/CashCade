'use client';

import { useMemo, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, KeyRound, Loader2, ShieldCheck } from 'lucide-react';
import { useLive } from '@/components/live-provider';

const STRENGTH_LABELS = ['Too short', 'Weak', 'Okay', 'Good', 'Strong'] as const;

/**
 * Google sign-ups start with no password of their own. This card asks for one
 * so the account is not tied to a single sign-in method. It stays until the
 * password exists (or the user hides it for this visit), because losing access
 * to the Google account would otherwise mean losing the account.
 */
export function SetPasswordPrompt() {
  const { snapshot, refresh, toast } = useLive();
  const [hidden, setHidden] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const strength = useMemo(() => {
    if (password.length < 8) return 0;
    let score = 1;
    if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
    if (/\d/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;
    if (password.length >= 14) score += 1;
    return Math.min(4, score);
  }, [password]);

  if (snapshot.account.passwordSet || hidden) return null;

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
      toast('Password set — you can now sign in with your email too.', 'success', 'Account secured');
      await refresh();
    } catch {
      setError('Network error. Check your connection and retry.');
    } finally {
      setBusy(false);
    }
  }

  if (saved) {
    return (
      <div className="mb-4 flex items-center gap-3 rounded-2xl border border-mint-400/30 bg-mint-400/[0.07] px-4 py-3">
        <CheckCircle2 className="h-5 w-5 shrink-0 text-mint-300" />
        <p className="text-sm font-medium text-mint-200">Password saved. You can sign in with email or Google.</p>
      </div>
    );
  }

  return (
    <div className="mb-4 overflow-hidden rounded-2xl border border-plum-500/25 bg-gradient-to-br from-plum-500/[0.10] via-ink-900/40 to-mint-400/[0.06]">
      <div className="flex flex-wrap items-start gap-3 px-4 pt-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-plum-500/20 text-plum-200">
          <KeyRound className="h-4 w-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-white">Set an account password</p>
          <p className="mt-0.5 text-[11.5px] leading-relaxed text-slate-400">
            You signed up with Google ({snapshot.account.email}). Add a password so you can still sign in with your
            email if Google is unavailable.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setHidden(true)}
          className="shrink-0 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition hover:bg-white/[0.05] hover:text-slate-300"
        >
          Later
        </button>
      </div>

      <form onSubmit={submit} className="mt-3 grid gap-2 px-4 pb-4 sm:grid-cols-2">
        <div className="relative">
          <input
            type={show ? 'text' : 'password'}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="input input-auth pr-11 text-sm"
            placeholder="New password"
            aria-label="New password"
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
        <input
          type={show ? 'text' : 'password'}
          value={confirm}
          onChange={(event) => setConfirm(event.target.value)}
          className="input input-auth text-sm"
          placeholder="Confirm password"
          aria-label="Confirm password"
          autoComplete="new-password"
          minLength={8}
          maxLength={200}
          required
        />

        <div className="sm:col-span-2">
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
          </div>
          <p className="mt-1 text-[10px] text-slate-500">
            {password ? STRENGTH_LABELS[strength] : 'At least 8 characters. Mix letters, numbers and a symbol.'}
          </p>
        </div>

        {error && (
          <p role="alert" className="sm:col-span-2 rounded-xl border border-coral/30 bg-coral/10 px-3 py-2 text-[11px] text-coral">
            {error}
          </p>
        )}

        <div className="flex items-center gap-2 sm:col-span-2">
          <button type="submit" disabled={busy} className="btn-primary btn-sm justify-center">
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />}
            {busy ? 'Saving…' : 'Save password'}
          </button>
          <span className="text-[10px] leading-relaxed text-slate-600">
            Google sign-in keeps working. You can change this later in Settings → Security.
          </span>
        </div>
      </form>
    </div>
  );
}
