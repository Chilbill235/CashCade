'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, Loader2, Lock, Mail, ShieldCheck, User } from 'lucide-react';

type Mode = 'login' | 'signup';

export function AuthForm({
  mode,
  nextPath,
  referral,
}: {
  mode: Mode;
  nextPath?: string;
  referral?: string;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [form, setForm] = useState({
    email: '',
    password: '',
    username: '',
    country: '',
    referral: referral ?? '',
  });

  const update = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }));

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setFieldErrors({});

    const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
    const payload =
      mode === 'login'
        ? { email: form.email, password: form.password }
        : {
            email: form.email,
            password: form.password,
            username: form.username,
            country: form.country,
            referral: form.referral,
          };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Something went wrong. Please try again.');
        if (data?.details && typeof data.details === 'object') setFieldErrors(data.details);
        setLoading(false);
        return;
      }
      router.push(nextPath && nextPath.startsWith('/') ? nextPath : '/dashboard');
      router.refresh();
    } catch {
      setError('Network error. Check your connection and retry.');
      setLoading(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {error && (
        <div className="rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">{error}</div>
      )}

      {mode === 'signup' && (
        <div>
          <label className="label" htmlFor="username">
            Username
          </label>
          <div className="relative mt-1.5">
            <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              id="username"
              className="input pl-10"
              placeholder="payoutking"
              autoComplete="username"
              value={form.username}
              onChange={update('username')}
              required
              minLength={3}
              maxLength={24}
            />
          </div>
          {fieldErrors.username && <p className="mt-1 text-xs text-coral">{fieldErrors.username[0]}</p>}
        </div>
      )}

      <div>
        <label className="label" htmlFor="email">
          Email
        </label>
        <div className="relative mt-1.5">
          <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            id="email"
            type="email"
            className="input pl-10"
            placeholder="you@example.com"
            autoComplete="email"
            value={form.email}
            onChange={update('email')}
            required
          />
        </div>
        {fieldErrors.email && <p className="mt-1 text-xs text-coral">{fieldErrors.email[0]}</p>}
      </div>

      <div>
        <label className="label" htmlFor="password">
          Password
        </label>
        <div className="relative mt-1.5">
          <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
          <input
            id="password"
            type="password"
            className="input pl-10"
            placeholder={mode === 'signup' ? 'At least 8 characters' : '••••••••'}
            autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            value={form.password}
            onChange={update('password')}
            required
            minLength={mode === 'signup' ? 8 : 1}
          />
        </div>
        {fieldErrors.password && <p className="mt-1 text-xs text-coral">{fieldErrors.password[0]}</p>}
      </div>

      {mode === 'signup' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="country">
              Country <span className="text-slate-600">(optional)</span>
            </label>
            <input
              id="country"
              className="input mt-1.5"
              placeholder="US"
              value={form.country}
              onChange={update('country')}
              maxLength={60}
            />
          </div>
          <div>
            <label className="label" htmlFor="referral">
              Referral code
            </label>
            <input
              id="referral"
              className="input mt-1.5 uppercase"
              placeholder="FRIEND"
              value={form.referral}
              onChange={update('referral')}
              maxLength={12}
            />
          </div>
        </div>
      )}

      <button type="submit" className="btn-primary w-full py-3" disabled={loading}>
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <>
            {mode === 'login' ? 'Sign in' : 'Create account'}
            <ArrowRight className="h-4 w-4" />
          </>
        )}
      </button>

      <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-500">
        <ShieldCheck className="h-3.5 w-3.5 text-mint-400/70" />
        Session cookies · device alerts · <span className="text-slate-400">no card required</span>
      </p>

      <p className="pt-1 text-center text-sm text-slate-500">
        {mode === 'login' ? (
          <>
            New here?{' '}
            <Link href="/signup" className="font-medium text-mint-300 hover:text-mint-200">
              Create a free account
            </Link>
          </>
        ) : (
          <>
            Already earning?{' '}
            <Link href="/login" className="font-medium text-mint-300 hover:text-mint-200">
              Sign in
            </Link>
          </>
        )}
      </p>
    </form>
  );
}
