'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { getClientDevice } from '@/lib/device-client';
import { formatDateTime } from '@/lib/format';
import { SignInLock, type SignInLockStatus } from '@/components/auth/signin-lock';
import {
  AlertTriangle,
  ArrowRight,
  BadgeCheck,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  ShieldCheck,
  User,
  Wallet,
} from 'lucide-react';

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

/** Three-dot pulse that reads as "working" inside a button without a spinner gap. */
function ButtonDots() {
  return (
    <span className="flex items-center gap-1" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className="h-1.5 w-1.5 animate-bounce rounded-full bg-ink-950/80"
          style={{ animationDelay: `${index * 120}ms`, animationDuration: '900ms' }}
        />
      ))}
    </span>
  );
}

const APPROVAL_STORAGE_KEY = 'cashcade:pending-approval';

type StoredApproval = {
  token: string;
  expiresAt: string;
  requestedAt: string;
  deviceLabel: string;
  approverLabel: string | null;
  ip: string | null;
  email: string;
  status: SignInLockStatus;
};

/**
 * A phone can suspend or reload the waiting tab while the user opens the push
 * notification. Keeping the token for the ten-minute window means the sign-in
 * resumes instead of forcing the user to type the password again.
 */
function readStoredApproval(): StoredApproval | null {
  try {
    const raw = window.sessionStorage.getItem(APPROVAL_STORAGE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw) as Partial<StoredApproval>;
    if (
      typeof saved.token !== 'string' ||
      typeof saved.expiresAt !== 'string' ||
      Date.parse(saved.expiresAt) <= Date.now()
    ) {
      window.sessionStorage.removeItem(APPROVAL_STORAGE_KEY);
      return null;
    }
    return {
      token: saved.token,
      expiresAt: saved.expiresAt,
      requestedAt: typeof saved.requestedAt === 'string' ? saved.requestedAt : new Date().toISOString(),
      deviceLabel: typeof saved.deviceLabel === 'string' ? saved.deviceLabel : 'This device',
      approverLabel: typeof saved.approverLabel === 'string' ? saved.approverLabel : null,
      ip: typeof saved.ip === 'string' ? saved.ip : null,
      email: typeof saved.email === 'string' ? saved.email : 'your account',
      status: 'waiting',
    };
  } catch {
    return null;
  }
}

function storeApproval(value: StoredApproval | null) {
  try {
    if (value) window.sessionStorage.setItem(APPROVAL_STORAGE_KEY, JSON.stringify(value));
    else window.sessionStorage.removeItem(APPROVAL_STORAGE_KEY);
  } catch {
    /* storage unavailable */
  }
}

export function AuthForm({
  mode,
  nextPath,
  referral,
  googleEnabled = false,
  pendingApproval = null,
}: {
  mode: Mode;
  nextPath?: string;
  referral?: string;
  googleEnabled?: boolean;
  /**
   * A Google sign-in that the callback held for confirmation. The OAuth round
   * trip cannot keep React state, so the token arrives by URL and the normal
   * approval poller takes over from here.
   */
  pendingApproval?: {
    token: string;
    expiresAt: string;
    deviceLabel?: string | null;
    approverLabel?: string | null;
    ip?: string | null;
  } | null;
}) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A blocked device/network gets a link to the full explanation instead of
  // only a red line of text.
  const [blockedCode, setBlockedCode] = useState<string | null>(null);
  // A device ban removes the session, so the form itself has to warn about it —
  // otherwise the user only finds out after typing a correct password.
  const [deviceBlock, setDeviceBlock] = useState<{ code: string; expiresAt: string | null } | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [twoFactor, setTwoFactor] = useState(false);
  const [totp, setTotp] = useState('');
  const [approval, setApproval] = useState<{
    token: string;
    expiresAt: string;
    requestedAt: string;
    deviceLabel: string;
    approverLabel: string | null;
    ip: string | null;
    email: string;
    status: SignInLockStatus;
  } | null>(null);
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

  // A Google sign-in held for confirmation arrives as URL parameters. Seeding
  // the lock after mount (not during render) keeps the countdown from causing a
  // hydration mismatch, and the token is stripped from the URL so reloading the
  // page cannot replay a spent approval.
  const pendingToken = pendingApproval?.token ?? null;
  useEffect(() => {
    if (!pendingToken || !pendingApproval) return;
    const next: StoredApproval = {
      token: pendingApproval.token,
      expiresAt: pendingApproval.expiresAt,
      requestedAt: new Date().toISOString(),
      deviceLabel: pendingApproval.deviceLabel || 'This device',
      approverLabel: pendingApproval.approverLabel ?? null,
      ip: pendingApproval.ip ?? null,
      email: 'your account',
      status: 'waiting',
    };
    setApproval(next);
    storeApproval(next);
    const url = new URL(window.location.href);
    for (const key of ['approval', 'expires', 'device', 'approver', 'ip']) url.searchParams.delete(key);
    window.history.replaceState(null, '', url.toString());
    // Only the token identifies the request; the rest is static per redirect.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingToken]);

  // Resume a request after the browser suspended or reloaded the waiting tab.
  useEffect(() => {
    if (pendingToken) return;
    const saved = readStoredApproval();
    if (saved) setApproval(saved);
  }, [pendingToken]);

  // While a new device waits for confirmation, poll the approval token. The
  // session cookie is issued by the poll response once it is approved.
  useEffect(() => {
    if (!approval || approval.status !== 'waiting') return;
    const token = approval.token;
    const deadline = Date.parse(approval.expiresAt);
    let stopped = false;
    let inFlight = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    function settle(status: SignInLockStatus) {
      setApproval((prev) => (prev ? { ...prev, status } : prev));
      if (status !== 'waiting') storeApproval(null);
    }

    function target() {
      return nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/dashboard';
    }

    function schedule(delay: number) {
      if (stopped) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void poll(), delay);
    }

    async function poll() {
      if (stopped || inFlight) return;
      if (Date.now() >= deadline) {
        settle('expired');
        return;
      }
      inFlight = true;
      let delay = 2_000;
      try {
        const response = await fetch(`/api/auth/approval/${encodeURIComponent(token)}`, {
          cache: 'no-store',
        });
        const data = await response.json().catch(() => ({}));
        if (stopped) return;

        if (response.ok && data.status === 'approved') {
          // The poll response is what set the session cookie. Show the outcome
          // first (the user just waited on this screen), then hard-navigate so
          // the dashboard is guaranteed to load with the new cookie.
          settle('approved');
          window.setTimeout(() => window.location.replace(target()), 700);
          return;
        }
        if (data.status === 'denied') {
          settle('denied');
          return;
        }
        if (data.status === 'cancelled') {
          storeApproval(null);
          setApproval(null);
          return;
        }
        if (response.status === 404 || data.status === 'expired' || data.status === 'claimed') {
          settle('expired');
          setError(data?.error ?? data?.message ?? null);
          return;
        }
        // Rate limiting and server blips are not answers. Keep waiting, just
        // slower, so a busy shared IP cannot cancel a legitimate approval.
        if (response.status === 429) delay = 12_000;
        else if (!response.ok) delay = 5_000;
      } catch {
        delay = 6_000;
      } finally {
        inFlight = false;
      }
      schedule(delay);
    }

    // A phone pauses timers while the user is in the notification shade. Poll
    // immediately when the tab becomes visible again, so approval signs in at
    // once instead of waiting for the next throttled timer.
    const wake = () => {
      if (stopped || document.visibilityState !== 'visible') return;
      if (timer) clearTimeout(timer);
      void poll();
    };
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);

    schedule(600);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener('focus', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [approval, nextPath]);

  async function cancelApproval() {
    const pending = approval;
    storeApproval(null);
    setApproval(null);
    if (!pending || pending.status !== 'waiting') return;
    await fetch(`/api/auth/approval/${encodeURIComponent(pending.token)}`, {
      method: 'DELETE',
      keepalive: true,
    }).catch(() => undefined);
  }

  /** Send the browser's device id through OAuth so the callback can gate it. */
  function startGoogle() {
    const target = nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/dashboard';
    const device = getClientDevice();
    const params = new URLSearchParams({ next: target, device: device.id, fingerprint: device.fingerprint });
    window.location.href = `/api/auth/google?${params.toString()}`;
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setLoading(true);
    setError(null);
    setBlockedCode(null);
    setFieldErrors({});

    const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
    const device = getClientDevice();
    const payload =
      mode === 'login'
        ? { email: form.email, password: form.password, ...(totp.trim() ? { totp: totp.trim() } : {}), device }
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
        const code = String(data?.code ?? '');
        setBlockedCode(
          code === 'device_banned' || code === 'ip_banned' || code === 'vpn_blocked' ? code : null,
        );
        if (code === 'account_banned' || code === 'account_frozen') {
          const params = new URLSearchParams({
            state: code === 'account_banned' ? 'banned' : 'frozen',
          });
          if (typeof data?.reason === 'string' && data.reason) params.set('reason', data.reason);
          if (typeof data?.statusUntil === 'string' && data.statusUntil) params.set('until', data.statusUntil);
          setLoading(false);
          window.location.assign(`/suspended?${params.toString()}`);
          return;
        }
        if (code === 'totp_required' || code === 'invalid_totp' || data?.twoFactorRequired) {
          setTwoFactor(true);
        } else if (code === 'invalid_credentials') {
          setTwoFactor(false);
          setTotp('');
        }
        if (data?.details && typeof data.details === 'object') setFieldErrors(data.details);
        setLoading(false);
        return;
      }
      if (data.approvalRequired && data.approvalToken) {
        // Leave the form data alone and lock the whole page instead: no
        // dashboard request is made until the other device approves.
        const next: StoredApproval = {
          token: data.approvalToken,
          expiresAt: data.expiresAt,
          requestedAt: new Date().toISOString(),
          deviceLabel: data.deviceLabel ?? 'This device',
          approverLabel: data.approverLabel ?? null,
          ip: data.ip ?? null,
          email: form.email,
          status: 'waiting',
        };
        setApproval(next);
        storeApproval(next);
        setLoading(false);
        return;
      }
      router.push(nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/dashboard');
      router.refresh();
    } catch {
      setError('Network error. Check your connection and retry.');
      setLoading(false);
    }
  }

  const isSignup = mode === 'signup';

  // This hook must run before the approval early return below. Calling it after
  // that return changed the hook count when the lock appeared and made React
  // throw instead of finishing the approved sign-in.
  useEffect(() => {
    let active = true;
    const device = getClientDevice();
    const params = new URLSearchParams({ device: device.id, fingerprint: device.fingerprint });
    fetch(`/api/device/status?${params.toString()}`, { cache: 'no-store' })
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        if (!active || !data?.blocked) return;
        setDeviceBlock({
          code: String(data.code ?? 'device_banned'),
          expiresAt: typeof data.expiresAt === 'string' ? data.expiresAt : null,
        });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  if (approval) {
    return (
      <SignInLock
        details={approval}
        onCancel={() => void cancelApproval()}
        onRetry={() => {
          storeApproval(null);
          setApproval(null);
          setError(null);
        }}
      />
    );
  }

  return (
    <div className="relative overflow-hidden rounded-[26px] border border-white/[0.09] bg-gradient-to-b from-ink-900/90 via-ink-900/75 to-ink-900/70 p-4 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.06),0_36px_100px_-50px_rgba(0,0,0,0.95)] backdrop-blur-xl sm:p-5">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/60 to-transparent"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-20 h-40 w-40 rounded-full bg-mint-400/[0.07] blur-2xl"
      />
      <div className="relative flex rounded-2xl border border-white/[0.08] bg-ink-950/60 p-1 shadow-[inset_0_1px_2px_rgba(0,0,0,0.3)]" role="tablist" aria-label="Account access">
        {[
          { href: '/login', label: 'Sign in', active: !isSignup },
          { href: '/signup', label: 'Create account', active: isSignup },
        ].map((tab) => (
          <Link
            key={tab.href}
            href={tab.href}
            role="tab"
            aria-selected={tab.active}
            className={`flex min-h-9 flex-1 items-center justify-center rounded-xl px-3 text-[12.5px] font-semibold transition ${
              tab.active
                ? 'bg-white/[0.09] text-white shadow-[0_1px_0_0_rgba(255,255,255,0.08)_inset]'
                : 'text-slate-500 hover:text-slate-300'
            }`}
          >
            {tab.label}
          </Link>
        ))}
      </div>

      {deviceBlock && (
        <div className="mt-3 rounded-2xl border border-coral/25 bg-coral/[0.07] px-3.5 py-2.5">
          <p className="flex items-center gap-1.5 text-[12px] font-semibold text-coral">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" /> This browser is blocked
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
            Signing in from this device will not restore access
            {deviceBlock.expiresAt ? ` before ${formatDateTime(deviceBlock.expiresAt)}` : ''}. Blocks are
            about the device, so a different browser here is blocked too.
          </p>
          <Link
            href={`/suspended?state=blocked&reason=${encodeURIComponent(deviceBlock.code)}`}
            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-coral hover:text-coral/80"
          >
            See details and appeal <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      )}

      <div className="relative mt-4">
        {googleEnabled ? (
          <a
            href={`/api/auth/google?next=${encodeURIComponent(nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/dashboard')}`}
            onClick={(event) => {
              // Only intercept plain left clicks; middle-click/ctrl-click keep
              // the plain URL, which still works (just without a device id).
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
              event.preventDefault();
              startGoogle();
            }}
            className="group flex min-h-12 w-full items-center justify-center gap-3 rounded-2xl bg-white px-4 text-sm font-semibold text-ink-950 shadow-[0_12px_40px_-20px_rgba(255,255,255,0.6)] transition hover:bg-slate-100 active:translate-y-px"
          >
            <span className="grid h-7 w-7 place-items-center rounded-full bg-white shadow-sm">
              <GoogleMark className="h-4 w-4" />
            </span>
            {isSignup ? 'Continue with Google' : 'Continue with Google'}
            <ArrowRight className="ml-auto h-4 w-4 text-ink-950/40 transition group-hover:translate-x-0.5 group-hover:text-ink-950" />
          </a>
        ) : (
          <button
            type="button"
            onClick={() => setError('Google sign-in needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET configured first.')}
            className="flex min-h-12 w-full items-center justify-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-sm font-semibold text-slate-300 transition hover:border-white/20 hover:bg-white/[0.07]"
            title="Google OAuth credentials are not configured"
          >
            <span className="grid h-7 w-7 place-items-center rounded-full bg-white/90">
              <GoogleMark className="h-4 w-4" />
            </span>
            Continue with Google
            <span className="ml-auto rounded-md bg-gold/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-gold">
              Setup
            </span>
          </button>
        )}

        <div className="my-4 flex items-center gap-3" aria-hidden="true">
          <span className="h-px flex-1 bg-white/[0.08]" />
          <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600">or use email</span>
          <span className="h-px flex-1 bg-white/[0.08]" />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2 rounded-2xl border border-coral/30 bg-coral/10 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-coral"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {blockedCode && (
        <Link
          href={`/suspended?state=blocked&reason=${encodeURIComponent(blockedCode)}`}
          className="mb-3 flex items-center justify-between gap-2 rounded-2xl border border-coral/25 bg-coral/[0.06] px-3.5 py-2.5 text-[12px] text-coral transition hover:bg-coral/[0.1]"
        >
          <span>See what is blocked and how to appeal it</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </Link>
      )}

      <form onSubmit={onSubmit} className="relative space-y-3">
        {isSignup && (
          <div>
            <label className="label" htmlFor="username">
              Username
            </label>
            <div className="relative mt-1.5">
              <User className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="username"
                className="input input-auth"
                placeholder="payoutking"
                autoComplete="username"
                value={form.username}
                onChange={update('username')}
                required
                minLength={3}
                maxLength={24}
              />
            </div>
            {fieldErrors.username && <p className="mt-1 text-[11px] text-coral">{fieldErrors.username[0]}</p>}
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
              inputMode="email"
              className="input input-auth"
              placeholder="you@example.com"
              autoComplete="email"
              value={form.email}
              onChange={update('email')}
              required
            />
          </div>
          {fieldErrors.email && <p className="mt-1 text-[11px] text-coral">{fieldErrors.email[0]}</p>}
        </div>

        <div>
          <div className="flex items-baseline justify-between">
            <label className="label" htmlFor="password">
              Password
            </label>
            {!isSignup && (
              <span className="text-[10px] text-slate-600" aria-hidden="true">
                Case sensitive
              </span>
            )}
          </div>
          <div className="relative mt-1.5">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              className="input input-auth"
              placeholder={isSignup ? 'At least 8 characters' : '••••••••'}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              value={form.password}
              onChange={update('password')}
              required
              minLength={isSignup ? 8 : 1}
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
          {fieldErrors.password && <p className="mt-1 text-[11px] text-coral">{fieldErrors.password[0]}</p>}
        </div>

        {!isSignup && twoFactor && (
          <div>
            <label className="label" htmlFor="totp">
              Authenticator code
            </label>
            <div className="relative mt-1.5">
              <KeyRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-mint-300" />
              <input
                id="totp"
                className="input input-auth"
                placeholder="6-digit code or backup code"
                autoComplete="one-time-code"
                autoCapitalize="characters"
                spellCheck={false}
                value={totp}
                onChange={(event) => setTotp(event.target.value)}
                required
                autoFocus
              />
            </div>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-500">
              Open your authenticator app for the 6-digit code, or enter one of your backup codes.
            </p>
          </div>
        )}

        {isSignup && (
          <div className="grid gap-3 sm:grid-cols-2">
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
                className="input mt-1.5 uppercase placeholder:normal-case"
                placeholder="FRIEND"
                value={form.referral}
                onChange={update('referral')}
                maxLength={12}
              />
            </div>
          </div>
        )}

        <button
          type="submit"
          className="btn-primary w-full py-3.5 text-[15px]"
          disabled={loading}
          aria-busy={loading}
        >
          {loading ? (
            <>
              <ButtonDots />
              <span>{isSignup ? 'Creating your account…' : 'Signing you in…'}</span>
            </>
          ) : (
            <>
              {isSignup ? 'Create account' : 'Sign in'}
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </form>

      <div className="relative mt-3 grid grid-cols-3 gap-1.5">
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

      <p className="relative mt-3 text-center text-[12.5px] text-slate-500">
        {isSignup ? (
          <>
            Already earning?{' '}
            <Link href="/login" className="font-medium text-mint-300 hover:text-mint-200">
              Sign in
            </Link>
          </>
        ) : (
          <>
            New here?{' '}
            <Link href="/signup" className="font-medium text-mint-300 hover:text-mint-200">
              Create a free account
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
