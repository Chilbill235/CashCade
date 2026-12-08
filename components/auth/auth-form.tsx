'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getClientDevice } from '@/lib/device-client';
import { LiveTime } from '@/components/ui/live-time';
import { ArrowRight, BadgeCheck, Loader2, Lock, Mail, ShieldCheck, User, Wallet } from 'lucide-react';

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
  const [approval, setApproval] = useState<{ token: string; expiresAt: string } | null>(null);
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

  // While a new device waits for confirmation, poll the approval token. The
  // session cookie is issued by the poll response once it is approved.
  useEffect(() => {
    if (!approval) return;
    const token = approval.token;
    const deadline = Date.parse(approval.expiresAt);
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      if (Date.now() >= deadline) {
        if (!stopped) {
          setApproval(null);
          setError('This sign-in request expired. Please try again.');
        }
        return;
      }

      let delay = 2_500;
      try {
        const response = await fetch(`/api/auth/approval/${encodeURIComponent(token)}`, {
          cache: 'no-store',
        });
        const data = await response.json().catch(() => ({}));
        if (stopped) return;

        if (response.ok && data.status === 'approved' && data.snapshot) {
          router.push(nextPath && nextPath.startsWith('/') ? nextPath : '/dashboard');
          router.refresh();
          return;
        }
        if (data.status === 'denied') {
          setApproval(null);
          setError('This sign-in was denied on your other device.');
          return;
        }
        if (data.status === 'cancelled') {
          setApproval(null);
          return;
        }
        if (response.status === 404 || data.status === 'expired' || data.status === 'claimed') {
          setApproval(null);
          setError(data?.error ?? data?.message ?? 'This sign-in request expired. Please try again.');
          return;
        }
        // Rate limiting and server blips are not answers. Keep waiting, just
        // slower, so a busy shared IP cannot cancel a legitimate approval.
        if (response.status === 429) delay = 15_000;
        else if (!response.ok) delay = 6_000;
      } catch {
        delay = 7_500;
      }
      if (!stopped) timer = setTimeout(poll, delay);
    }

    timer = setTimeout(poll, 1_200);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [approval, nextPath, router]);

  async function cancelApproval() {
    const pending = approval;
    setApproval(null);
    if (!pending) return;
    await fetch(`/api/auth/approval/${encodeURIComponent(pending.token)}`, { method: 'DELETE' }).catch(
      () => undefined,
    );
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setFieldErrors({});

    const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
    const device = getClientDevice();
    const payload =
      mode === 'login'
        ? { email: form.email, password: form.password, device }
        : {
            email: form.email,
            password: form.password,
            username: form.username,
            country: form.country,
            referral: form.referral,
            device,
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
      if (data.approvalRequired && data.approvalToken) {
        setApproval({ token: data.approvalToken, expiresAt: data.expiresAt });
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

  if (approval) {
    return (
      <div className="rounded-3xl border border-gold/25 bg-ink-900/45 p-5 text-center shadow-[0_30px_90px_-50px_rgba(0,0,0,0.9)] backdrop-blur-sm">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-gold/10 text-gold">
          <ShieldCheck className="h-6 w-6 animate-pulse" />
        </span>
        <p className="mt-3 text-sm font-semibold text-white">Confirm this sign-in</p>
        <p className="mt-1 text-xs leading-relaxed text-slate-400">
          We sent a request to your other signed-in devices. Approve it there and this device finishes signing in
          automatically.
        </p>
        <p className="mt-3 rounded-xl border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-[11px] leading-relaxed text-slate-500">
          On iPhone, long-press the notification, then tap <span className="text-slate-300">View</span> to open the
          approval screen.
        </p>
        <div className="mt-3 flex items-center justify-center gap-2 text-[11px] text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Waiting for confirmation…
        </div>
        <p className="mt-1 text-[11px] text-slate-600">
          Request expires <LiveTime iso={approval.expiresAt} />
        </p>
        <button
          type="button"
          onClick={() => void cancelApproval()}
          className="btn-ghost btn-sm mt-3 w-full justify-center"
        >
          Cancel request
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4 rounded-3xl border border-white/[0.08] bg-ink-900/45 p-4 shadow-[0_30px_90px_-50px_rgba(0,0,0,0.9)] backdrop-blur-sm sm:p-5">
      <div className="flex rounded-xl border border-white/[0.08] bg-ink-950/50 p-1" role="tablist" aria-label="Account access">
        <Link
          href="/login"
          role="tab"
          aria-selected={mode === 'login'}
          className={`flex-1 rounded-lg px-3 py-2 text-center text-xs font-semibold transition ${
            mode === 'login' ? 'bg-white/[0.08] text-white' : 'text-slate-500 hover:text-slate-300'
          }`}
        >
          Sign in
        </Link>
        <Link
          href="/signup"
          role="tab"
          aria-selected={mode === 'signup'}
          className={`flex-1 rounded-lg px-3 py-2 text-center text-xs font-semibold transition ${
            mode === 'signup' ? 'bg-white/[0.08] text-white' : 'text-slate-500 hover:text-slate-300'
          }`}
        >
          Create account
        </Link>
      </div>

      <div className="space-y-3">
        {googleEnabled ? (
          <a
            href={`/api/auth/google?next=${encodeURIComponent(nextPath && nextPath.startsWith('/') ? nextPath : '/dashboard')}`}
            className="group flex min-h-12 w-full items-center justify-center gap-3 rounded-xl bg-white px-4 py-3 text-sm font-semibold text-ink-950 shadow-[0_12px_40px_-20px_rgba(255,255,255,0.6)] transition hover:bg-slate-100 active:translate-y-px"
          >
            <span className="grid h-7 w-7 place-items-center rounded-full bg-white shadow-sm">
              <GoogleMark className="h-4 w-4" />
            </span>
            {mode === 'login' ? 'Continue with Google' : 'Create account with Google'}
            <ArrowRight className="ml-auto h-4 w-4 text-ink-950/40 transition group-hover:translate-x-0.5 group-hover:text-ink-950" />
          </a>
        ) : (
          <button
            type="button"
            onClick={() => setError('Google sign-in needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET configured first.')}
            className="flex min-h-12 w-full items-center justify-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-semibold text-slate-300 transition hover:border-white/20 hover:bg-white/[0.07]"
            title="Google OAuth credentials are not configured"
          >
            <span className="grid h-7 w-7 place-items-center rounded-full bg-white/90">
              <GoogleMark className="h-4 w-4" />
            </span>
            {mode === 'login' ? 'Continue with Google' : 'Create account with Google'}
            <span className="ml-auto rounded-md bg-gold/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-gold">
              Setup needed
            </span>
          </button>
        )}
        <div className="flex items-center gap-3" aria-hidden="true">
          <span className="h-px flex-1 bg-white/[0.08]" />
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600">or use email</span>
          <span className="h-px flex-1 bg-white/[0.08]" />
        </div>
      </div>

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

      <div className="grid grid-cols-3 gap-1.5 pt-1">
        {[
          { icon: ShieldCheck, label: 'Secure session' },
          { icon: Wallet, label: 'Crypto payouts' },
          { icon: BadgeCheck, label: 'No card needed' },
        ].map((item) => (
          <span
            key={item.label}
            className="flex min-w-0 flex-col items-center gap-1 rounded-xl border border-white/[0.05] bg-white/[0.02] px-1.5 py-2 text-center text-[9px] font-medium text-slate-500"
          >
            <item.icon className="h-3.5 w-3.5 text-mint-400/70" />
            {item.label}
          </span>
        ))}
      </div>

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
