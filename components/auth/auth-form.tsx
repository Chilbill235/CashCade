'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { ArrowRight, Loader2, Lock, Mail, ShieldCheck, User } from 'lucide-react';

type Mode = 'login' | 'signup';

function GoogleMark({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3h3.86c2.26-2.09 3.56-5.17 3.56-8.87Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09A11.99 11.99 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29a7.2 7.2 0 0 1 0-4.58V6.62H1.29a12 12 0 0 0 0 10.76l3.98-3.09Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A11.99 11.99 0 0 0 1.29 6.62l3.98 3.09C6.22 6.86 8.87 4.75 12 4.75Z"
      />
    </svg>
  );
}

export function AuthForm({
  mode,
  nextPath,
  referral,
  googleEnabled = false,
}: {
  mode: Mode;
  nextPath?: string;
  referral?: string;
  googleEnabled?: boolean;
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
      {googleEnabled && (
        <div className="space-y-4">
          <a
            href={`/api/auth/google?next=${encodeURIComponent(nextPath && nextPath.startsWith('/') ? nextPath : '/dashboard')}`}
            className="btn-ghost w-full justify-center gap-2.5 py-3 text-sm font-semibold"
          >
            <GoogleMark />
            {mode === 'login' ? 'Continue with Google' : 'Sign up with Google'}
          </a>
          <div className="flex items-center gap-3" aria-hidden="true">
            <span className="h-px flex-1 bg-white/[0.08]" />
            <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600">or use email</span>
            <span className="h-px flex-1 bg-white/[0.08]" />
          </div>
        </div>
      )}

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
