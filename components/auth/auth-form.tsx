'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { getClientDevice } from '@/lib/device-client';
import { formatDateTime } from '@/lib/format';
import { SignInLock, type SignInLockStatus } from '@/components/auth/signin-lock';
import { TwoFactorGate } from '@/components/auth/two-factor-gate';
import { GoogleTwoFactorGate } from '@/components/auth/google-two-factor-gate';
import { PasskeyLoginButton } from '@/components/auth/passkey-login-button';
import { scorePassword } from '@/lib/password-strength';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from '@/components/icons';

type Mode = 'login' | 'signup';

function safePath(value?: string): string {
  return value && value.startsWith('/') && !value.startsWith('//') ? value : '';
}

/**
 * Finish sign-in with a full page load.
 *
 * A soft router push can reuse client router state in the installed app and
 * leave the next screen without its styles or chunks until the app is closed
 * and reopened. A hard navigation always loads a clean document with the new
 * session cookie, and also clears the 2FA scroll lock.
 */
function completeSignIn(target: string) {
  try {
    document.documentElement.style.overflow = '';
    document.body.style.overflow = '';
    window.sessionStorage.removeItem('cashcade:chunk-reload');
  } catch {
    /* storage or DOM unavailable */
  }
  window.location.replace(target);
}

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

function TelegramMark({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21.94 4.3 18.6 20.1c-.25 1.15-.94 1.43-1.9.89l-5.25-3.87-2.54 2.44c-.28.28-.52.52-1.06.52l.38-5.37 9.77-8.82c.42-.38-.09-.59-.65-.21L5.27 13.2.08 11.58c-1.13-.35-1.15-1.13.24-1.67l20.43-7.88c.94-.35 1.77.22 1.19 2.27Z" />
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
  telegramEnabled = false,
  pendingApproval = null,
  initialEmail = '',
  googleTwoFactor = null,
}: {
  mode: Mode;
  nextPath?: string;
  referral?: string;
  googleEnabled?: boolean;
  telegramEnabled?: boolean;
  initialEmail?: string;
  /** Google proved the email and the account still needs its authenticator. */
  googleTwoFactor?: { email: string } | null;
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
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blockedCode, setBlockedCode] = useState<string | null>(null);
  const [deviceBlock, setDeviceBlock] = useState<{ code: string; expiresAt: string | null } | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [twoFactor, setTwoFactor] = useState(false);
  const [approval, setApproval] = useState<StoredApproval | null>(null);
  const [telegramPending, setTelegramPending] = useState<{
    token: string;
    deepLink: string;
    botUsername: string;
    expiresAt: number;
  } | null>(null);
  const [telegramBusy, setTelegramBusy] = useState(false);
  const [telegramCopied, setTelegramCopied] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [form, setForm] = useState({
    email: initialEmail ?? '',
    password: '',
    username: '',
    country: '',
    referral: referral ?? '',
  });

  const update = (key: keyof typeof form) => (event: React.ChangeEvent<HTMLInputElement>) =>
    setForm((prev) => ({ ...prev, [key]: event.target.value }));

  const safeNext = safePath(nextPath);
  const nextQuery = safeNext ? `next=${encodeURIComponent(safeNext)}` : '';
  const loginHref = `/login${nextQuery ? `?${nextQuery}` : ''}`;
  const signupParams = new URLSearchParams();
  if (safeNext) signupParams.set('next', safeNext);
  if (referral) signupParams.set('ref', referral);
  const signupHref = `/signup${signupParams.toString() ? `?${signupParams.toString()}` : ''}`;
  const forgotParams = new URLSearchParams();
  if (safeNext) forgotParams.set('next', safeNext);
  if (form.email.trim()) forgotParams.set('email', form.email.trim());
  const forgotHref = `/forgot-password${forgotParams.toString() ? `?${forgotParams.toString()}` : ''}`;

  // A Google sign-in held for confirmation arrives as URL parameters.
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

  // While a new device waits for confirmation, poll the approval token.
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
      return safePath(nextPath) || '/dashboard';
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
        const response = await fetch(`/api/auth/approval/${encodeURIComponent(token)}`, { cache: 'no-store' });
        const data = await response.json().catch(() => ({}));
        if (stopped) return;

        if (response.ok && data.status === 'approved') {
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
        if (response.status === 429) delay = 12_000;
        else if (!response.ok) delay = 5_000;
      } catch {
        delay = 6_000;
      } finally {
        inFlight = false;
      }
      schedule(delay);
    }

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

  async function startTelegram() {
    if (!telegramEnabled) {
      setError('Telegram sign-in needs TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET configured first.');
      return;
    }
    if (telegramBusy || loading) return;
    setError(null);
    setTelegramCopied(false);
    setTelegramBusy(true);
    try {
      const response = await fetch('/api/auth/telegram/start', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data?.error ?? 'Could not start Telegram sign-in. Please try again.');
        return;
      }
      if (!data?.token || !data?.deepLink) {
        setError('Telegram sign-in response was incomplete. Please try again.');
        return;
      }
      const pending = {
        token: String(data.token),
        deepLink: String(data.deepLink),
        botUsername: String(data.botUsername ?? ''),
        expiresAt: Date.now() + (Number(data.expiresInSeconds) || 600) * 1000,
      };
      setTelegramPending(pending);
      window.open(pending.deepLink, '_blank', 'noopener,noreferrer');
    } catch {
      setError('Network error. Check your connection and try again.');
    } finally {
      setTelegramBusy(false);
    }
  }

  async function copyTelegramCommand() {
    if (!telegramPending) return;
    try {
      await navigator.clipboard.writeText(`/start login_${telegramPending.token}`);
      setTelegramCopied(true);
      window.setTimeout(() => setTelegramCopied(false), 1800);
    } catch {
      setError('Could not copy the command. Copy it manually instead.');
    }
  }

  function cancelTelegram() {
    setTelegramPending(null);
    setTelegramCopied(false);
  }

  // Poll the single-use login token until Telegram confirms it, then finish sign-in.
  useEffect(() => {
    if (!telegramPending) return;
    const { token, expiresAt } = telegramPending;
    let stopped = false;
    let inFlight = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    function finishWithError(message: string) {
      if (stopped) return;
      stopped = true;
      setTelegramPending(null);
      setError(message);
    }

    function schedule(delay: number) {
      if (stopped) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void poll(), delay);
    }

    async function poll() {
      if (stopped || inFlight) return;
      if (Date.now() >= expiresAt) {
        finishWithError('Telegram sign-in expired. Tap Continue with Telegram to try again.');
        return;
      }
      inFlight = true;
      let delay = 2_000;
      try {
        const response = await fetch('/api/auth/telegram/status', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token, device: getClientDevice() }),
        });
        const data = await response.json().catch(() => ({}));
        if (stopped) return;
        if (response.ok && data?.status === 'completed') {
          stopped = true;
          setTelegramPending(null);
          completeSignIn(safePath(nextPath) || '/dashboard');
          return;
        }
        if (response.ok && data?.status === 'approval_required' && data?.approvalToken) {
          stopped = true;
          setTelegramPending(null);
          const nextApproval: StoredApproval = {
            token: String(data.approvalToken),
            expiresAt:
              typeof data.expiresAt === 'string' && Number.isFinite(Date.parse(data.expiresAt))
                ? data.expiresAt
                : new Date(Date.now() + 10 * 60_000).toISOString(),
            requestedAt: new Date().toISOString(),
            deviceLabel: typeof data.deviceLabel === 'string' ? data.deviceLabel : 'This device',
            approverLabel: typeof data.approverLabel === 'string' ? data.approverLabel : null,
            ip: typeof data.ip === 'string' ? data.ip : null,
            email: 'your account',
            status: 'waiting',
          };
          setApproval(nextApproval);
          storeApproval(nextApproval);
          return;
        }
        if (response.ok && data?.status === 'pending') {
          /* keep waiting for the bot Start tap */
        } else if (!response.ok) {
          const code = String(data?.code ?? '');
          if (code === 'account_banned' || code === 'account_frozen') {
            const params = new URLSearchParams({ state: code === 'account_banned' ? 'banned' : 'frozen' });
            if (typeof data?.reason === 'string' && data.reason) params.set('reason', data.reason);
            if (typeof data?.statusUntil === 'string' && data.statusUntil) params.set('until', data.statusUntil);
            stopped = true;
            window.location.assign(`/suspended?${params.toString()}`);
            return;
          }
          finishWithError(data?.error ?? 'Telegram sign-in could not be completed.');
          return;
        }
      } catch {
        delay = 4_000;
      } finally {
        inFlight = false;
      }
      schedule(delay);
    }

    const wake = () => {
      if (stopped || document.visibilityState !== 'visible') return;
      if (timer) clearTimeout(timer);
      void poll();
    };
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);
    schedule(900);
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
      window.removeEventListener('focus', wake);
      document.removeEventListener('visibilitychange', wake);
    };
  }, [telegramPending, nextPath]);

  /** Send the full browser device identity through OAuth so the callback can gate it. */
  function startGoogle() {
    const target = safePath(nextPath) || '/dashboard';
    const device = getClientDevice();
    const params = new URLSearchParams({
      next: target,
      device: device.id,
      fingerprint: device.fingerprint,
      platform: device.platform,
      timezone: device.timezone,
      language: device.language,
      screen: device.screen,
      touch: String(Boolean(device.touch)),
      memory: String(device.memory ?? ''),
    });
    window.location.href = `/api/auth/google?${params.toString()}`;
  }

  function resetTwoFactor() {
    setTwoFactor(false);
    setError(null);
    setFieldErrors({});
  }

  function trackCapsLock(event: React.KeyboardEvent<HTMLInputElement>) {
    if (typeof event.getModifierState === 'function') {
      setCapsLock(event.getModifierState('CapsLock'));
    }
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setBlockedCode(null);
    setFieldErrors({});

    if (mode === 'signup' && form.password !== confirmPassword) {
      setError('The two passwords do not match.');
      setFieldErrors({ confirm: ['The two passwords do not match.'] });
      return;
    }

    setLoading(true);

    const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
    const device = getClientDevice();
    const payload =
      mode === 'login'
        ? {
            email: form.email.trim(),
            password: form.password,
            device,
          }
        : {
            email: form.email.trim(),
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
        signal: AbortSignal.timeout(25_000),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        const code = String(data?.code ?? '');
        if (code === 'account_banned' || code === 'account_frozen') {
          const params = new URLSearchParams({ state: code === 'account_banned' ? 'banned' : 'frozen' });
          if (typeof data?.reason === 'string' && data.reason) params.set('reason', data.reason);
          if (typeof data?.statusUntil === 'string' && data.statusUntil) params.set('until', data.statusUntil);
          setLoading(false);
          window.location.assign(`/suspended?${params.toString()}`);
          return;
        }
        if (code === 'totp_required') {
          setTwoFactor(true);
          setError(null);
          setFieldErrors({});
          setLoading(false);
          return;
        }
        if (code === 'invalid_totp' || data?.twoFactorRequired) {
          setTwoFactor(true);
          setError(null);
          setLoading(false);
          return;
        }
        if (code === 'invalid_credentials') {
          setTwoFactor(false);
        }
        setError(data?.error ?? 'Something went wrong. Please try again.');
        setBlockedCode(code === 'device_banned' || code === 'ip_banned' || code === 'vpn_blocked' ? code : null);
        if (data?.details && typeof data.details === 'object') setFieldErrors(data.details);
        setLoading(false);
        return;
      }
      if (data.approvalRequired && data.approvalToken) {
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
      setTwoFactor(false);
      completeSignIn(safePath(nextPath) || '/dashboard');
    } catch (error) {
      const timedOut = error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError');
      setError(
        timedOut
          ? 'The sign-in request timed out. Check your connection and try again.'
          : 'Network error. Check your connection and retry.',
      );
      setLoading(false);
    }
  }

  /**
   * The password was already checked. This second request adds the current
   * authenticator or backup code and finishes the same sign-in. Errors are
   * thrown so the full-screen code gate can show them in place.
   */
  async function sendTwoFactorEmail() {
    const response = await fetch('/api/auth/two-factor/email', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email: form.email.trim(), password: form.password }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.error ?? 'Could not send the email code. Try again.');
    }
    return {
      maskedEmail: typeof data?.maskedEmail === 'string' ? data.maskedEmail : undefined,
      expiresInMinutes: typeof data?.expiresInMinutes === 'number' ? data.expiresInMinutes : undefined,
    };
  }

  async function verifyTwoFactor(code: string) {
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        email: form.email.trim(),
        password: form.password,
        totp: code,
        device: getClientDevice(),
      }),
      signal: AbortSignal.timeout(25_000),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const codeName = String(data?.code ?? '');
      if (codeName === 'account_banned' || codeName === 'account_frozen') {
        const params = new URLSearchParams({ state: codeName === 'account_banned' ? 'banned' : 'frozen' });
        if (typeof data?.reason === 'string' && data.reason) params.set('reason', data.reason);
        if (typeof data?.statusUntil === 'string' && data.statusUntil) params.set('until', data.statusUntil);
        window.location.assign(`/suspended?${params.toString()}`);
        throw new Error('This account cannot sign in right now.');
      }
      if (codeName === 'invalid_credentials') {
        setTwoFactor(false);
        setError('Your password changed. Sign in again.');
        throw new Error('Your password changed. Sign in again.');
      }
      throw new Error(data?.error ?? 'That code was not accepted. Try again.');
    }
    if (data.approvalRequired && data.approvalToken) {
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
      setTwoFactor(false);
      return;
    }
    setTwoFactor(false);
    completeSignIn(safePath(nextPath) || '/dashboard');
  }

  const isSignup = mode === 'signup';
  const strength = scorePassword(form.password);
  const strengthTone =
    strength.score === 4
      ? 'bg-mint-400'
      : strength.score === 3
        ? 'bg-emerald-400'
        : strength.score === 2
          ? 'bg-gold'
          : 'bg-coral';

  // This hook must run before the approval/two-factor early returns below.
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

  if (googleTwoFactor) {
    return <GoogleTwoFactorGate email={googleTwoFactor.email} />;
  }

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

  if (!isSignup && twoFactor) {
    return (
      <TwoFactorGate
        email={form.email.trim()}
        methodLabel="Email & password"
        onVerify={verifyTwoFactor}
        onSendEmailCode={sendTwoFactorEmail}
        onBack={resetTwoFactor}
        backLabel="Back to password"
      />
    );
  }

  return (
    <div className="auth-card relative overflow-hidden rounded-[28px] border border-white/[0.09] bg-[#080b14]/92 p-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.065),0_34px_90px_-50px_rgba(0,0,0,0.98)] backdrop-blur-2xl sm:p-6">
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-8 top-0 h-px bg-gradient-to-r from-transparent via-mint-400/45 to-transparent"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-20 h-40 w-40 rounded-full bg-mint-400/[0.05] blur-2xl"
      />
      <div
        className="relative flex rounded-2xl border border-white/[0.07] bg-[#04060b]/80 p-1 shadow-[inset_0_1px_2px_rgba(0,0,0,0.35)]"
        role="tablist"
        aria-label="Account access"
      >
        {[
          { href: loginHref, label: 'Sign in', active: !isSignup },
          { href: signupHref, label: 'Create account', active: isSignup },
        ].map((tab) => (
          <Link
            key={tab.label}
            href={tab.href}
            role="tab"
            aria-selected={tab.active}
            className={`relative flex min-h-11 flex-1 items-center justify-center rounded-xl px-3 text-[13px] font-semibold transition-all duration-200 ${
              tab.active
                ? 'bg-mint-400/[0.14] text-mint-100 shadow-[inset_0_0_0_1px_rgba(78,242,192,0.24),0_8px_20px_-14px_rgba(78,242,192,0.7)]'
                : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-200'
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
            {deviceBlock.expiresAt ? ` before ${formatDateTime(deviceBlock.expiresAt)}` : ''}. Blocks are about the
            device, so a different browser here is blocked too.
          </p>
          <Link
            href={`/suspended?state=blocked&reason=${encodeURIComponent(deviceBlock.code)}`}
            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-coral hover:text-coral/80"
          >
            See details and appeal <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      )}

      <div className="relative mt-5">
        {telegramPending ? (
          <div className="animate-pop-in rounded-2xl border border-[#2AABEE]/25 bg-[#2AABEE]/[0.06] p-4">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[#2AABEE] text-white shadow-[0_12px_30px_-14px_rgba(42,171,238,0.9)]">
                <TelegramMark className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-white">Waiting for Telegram</p>
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#2AABEE]/30 bg-[#2AABEE]/10 px-2 py-0.5 text-[10px] font-semibold text-sky-200">
                    <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[#2AABEE]" /> auto sign-in
                  </span>
                </div>
                <p className="mt-1 text-[11.5px] leading-relaxed text-slate-400">
                  Tap <span className="font-semibold text-slate-200">Start</span> in the Telegram chat
                  {telegramPending.botUsername ? (
                    <>
                      {' '}
                      with <span className="font-semibold text-slate-200">@{telegramPending.botUsername}</span>
                    </>
                  ) : null}
                  . This browser signs in automatically.
                </p>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              <a
                href={telegramPending.deepLink}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#2AABEE]/35 bg-[#2AABEE]/15 px-3 text-xs font-semibold text-sky-100 transition hover:border-[#2AABEE]/55 hover:bg-[#2AABEE]/20"
              >
                Open Telegram <ArrowRight className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={() => void copyTelegramCommand()}
                className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/[0.09] bg-white/[0.03] px-3 text-xs font-semibold text-slate-300 transition hover:border-white/20 hover:text-white"
              >
                {telegramCopied ? <Check className="h-3.5 w-3.5 text-mint-300" /> : <Copy className="h-3.5 w-3.5" />}
                {telegramCopied ? 'Copied' : 'Copy command'}
              </button>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-[#05060b]/60 px-3 py-2">
              <code className="min-w-0 flex-1 break-all font-mono text-[10px] leading-relaxed text-slate-400">
                /start login_{telegramPending.token}
              </code>
              <button
                type="button"
                onClick={cancelTelegram}
                className="min-h-[32px] shrink-0 rounded-lg px-2 text-[10.5px] font-semibold text-slate-500 transition hover:bg-white/[0.05] hover:text-slate-200"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="auth-stagger space-y-2.5">
              {googleEnabled ? (
                <a
                  href={`/api/auth/google?next=${encodeURIComponent(safeNext || '/dashboard')}`}
                  onClick={(event) => {
                    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
                    event.preventDefault();
                    startGoogle();
                  }}
                  className="auth-ctrl group flex min-h-[52px] w-full items-center justify-center gap-3 rounded-2xl bg-white px-4 text-sm font-semibold text-ink-950 shadow-[0_14px_44px_-22px_rgba(255,255,255,0.6)] transition hover:-translate-y-px hover:bg-slate-100 active:translate-y-0"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-white shadow-sm">
                    <GoogleMark className="h-4 w-4" />
                  </span>
                  Continue with Google
                  <ArrowRight className="ml-auto h-4 w-4 text-ink-950/40 transition group-hover:translate-x-0.5 group-hover:text-ink-950" />
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => setError('Google sign-in needs GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET configured first.')}
                  className="flex min-h-[52px] w-full items-center justify-center gap-3 rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-sm font-semibold text-slate-300 transition hover:border-white/20 hover:bg-white/[0.07]"
                  title="Google OAuth credentials are not configured"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-white/90">
                    <GoogleMark className="h-4 w-4" />
                  </span>
                  Continue with Google
                  <span className="ml-auto rounded-md bg-gold/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-gold">
                    Setup
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void startTelegram()}
                disabled={telegramBusy || loading}
                title={telegramEnabled ? 'Sign in with Telegram' : 'Telegram bot credentials are not configured'}
                className={`auth-ctrl group flex min-h-[52px] w-full items-center justify-center gap-3 rounded-2xl border px-4 text-sm font-semibold transition active:translate-y-px disabled:cursor-not-allowed disabled:opacity-60 ${
                  telegramEnabled
                    ? 'border-[#2AABEE]/35 bg-[#2AABEE]/[0.1] text-sky-100 hover:border-[#2AABEE]/60 hover:bg-[#2AABEE]/[0.16]'
                    : 'border-white/10 bg-white/[0.04] text-slate-300 hover:border-white/20 hover:bg-white/[0.07]'
                }`}
              >
                <span className="grid h-8 w-8 place-items-center rounded-full bg-[#2AABEE] text-white shadow-[0_8px_20px_-10px_rgba(42,171,238,0.9)]">
                  <TelegramMark className="h-4 w-4" />
                </span>
                {telegramBusy ? 'Opening Telegram…' : 'Continue with Telegram'}
                {telegramEnabled ? (
                  <ArrowRight className="ml-auto h-4 w-4 text-sky-200/50 transition group-hover:translate-x-0.5 group-hover:text-sky-100" />
                ) : (
                  <span className="ml-auto rounded-md bg-gold/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-wide text-gold">
                    Setup
                  </span>
                )}
              </button>
            </div>

            <div className="my-4 flex items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1 bg-white/[0.08]" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600">
                or continue with email
              </span>
              <span className="h-px flex-1 bg-white/[0.08]" />
            </div>
          </>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mb-3 flex items-start gap-2 rounded-2xl border border-coral/30 bg-coral/10 px-3.5 py-2.5 text-[12.5px] leading-relaxed text-coral animate-pop-in"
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

      <form onSubmit={onSubmit} className="auth-stagger relative space-y-3">
        {isSignup && (
          <div>
            <label className="label" htmlFor="username">
              Username
            </label>
            <div className="relative mt-1.5">
              <User className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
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
            <Mail className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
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
          <label className="label" htmlFor="password">
            Password
          </label>
          <div className="relative mt-1.5">
            <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              id="password"
              type={showPassword ? 'text' : 'password'}
              className="input input-auth"
              placeholder={isSignup ? 'At least 8 characters' : '••••••••'}
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              autoFocus={!isSignup && Boolean(initialEmail)}
              value={form.password}
              onChange={update('password')}
              onKeyDown={trackCapsLock}
              onKeyUp={trackCapsLock}
              onBlur={() => setCapsLock(false)}
              required
              minLength={isSignup ? 8 : 1}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={isSignup ? 'password-strength' : undefined}
            />
            <button
              type="button"
              onClick={() => setShowPassword((value) => !value)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute right-1.5 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-xl text-slate-500 transition hover:bg-white/[0.06] hover:text-slate-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mint-400/50"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {capsLock && (
            <p
              role="status"
              className="mt-1.5 flex items-center gap-1.5 text-[11px] font-medium text-gold"
            >
              <AlertTriangle className="h-3 w-3 shrink-0" /> Caps Lock is on
            </p>
          )}
          {fieldErrors.password && <p className="mt-1 text-[11px] text-coral">{fieldErrors.password[0]}</p>}
          {!isSignup && (
            <div className="mt-2 flex justify-end">
              <Link
                href={forgotHref}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-1.5 text-[11.5px] font-semibold text-slate-300 transition hover:border-mint-400/30 hover:bg-mint-400/[0.07] hover:text-mint-200"
              >
                Forgot password?
                <ArrowRight className="h-3 w-3" />
              </Link>
            </div>
          )}
          {isSignup && form.password.length > 0 && (
            <div id="password-strength" className="mt-2">
              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <span className="text-slate-500">Password strength</span>
                <span
                  className={
                    strength.score >= 3
                      ? 'font-semibold text-mint-300'
                      : strength.score === 2
                        ? 'font-semibold text-gold'
                        : 'font-semibold text-coral'
                  }
                >
                  {strength.label}
                </span>
              </div>
              <div className="mt-1.5 flex gap-1" aria-hidden="true">
                {[0, 1, 2, 3].map((index) => (
                  <span
                    key={index}
                    className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                      index < strength.score ? strengthTone : 'bg-white/[0.08]'
                    }`}
                  />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10.5px]">
                {[
                  { ok: strength.checks.length, label: '8+ characters' },
                  { ok: strength.checks.mixedCase, label: 'Upper & lowercase' },
                  { ok: strength.checks.number, label: 'A number' },
                ].map((item) => (
                  <span
                    key={item.label}
                    className={`inline-flex items-center gap-1 transition ${
                      item.ok ? 'text-mint-300' : 'text-slate-600'
                    }`}
                  >
                    <Check className="h-3 w-3" /> {item.label}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>

        {isSignup && (
          <div>
            <label className="label" htmlFor="confirm-password">
              Confirm password
            </label>
            <div className="relative mt-1.5">
              <Lock className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
              <input
                id="confirm-password"
                type={showPassword ? 'text' : 'password'}
                className="input input-auth"
                placeholder="Type it again"
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                required
                minLength={8}
                aria-invalid={Boolean(fieldErrors.confirm)}
              />
              {confirmPassword.length > 0 && (
                <span
                  className={`pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[10px] font-semibold ${
                    form.password === confirmPassword ? 'text-mint-300' : 'text-slate-500'
                  }`}
                >
                  {form.password === confirmPassword ? 'Match' : '—'}
                </span>
              )}
            </div>
            {fieldErrors.confirm && <p className="mt-1 text-[11px] text-coral">{fieldErrors.confirm[0]}</p>}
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
          className="btn-primary auth-cta mt-1 min-h-[3.25rem] w-full rounded-2xl px-5 py-3.5 text-[15px]"
          disabled={loading}
          aria-busy={loading}
        >
          {!loading && <span className="btn-sheen" aria-hidden="true" />}
          {loading ? (
            <>
              <ButtonDots />
              <span>{isSignup ? 'Creating your account…' : 'Signing you in…'}</span>
            </>
          ) : (
            <>
              {isSignup ? 'Create account' : 'Sign in securely'}
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>

        {!isSignup && (
          <>
            <div className="my-3 flex items-center gap-3" aria-hidden="true">
              <span className="h-px flex-1 bg-white/[0.08]" />
              <span className="text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-600">or verify faster</span>
              <span className="h-px flex-1 bg-white/[0.08]" />
            </div>
            <PasskeyLoginButton email={form.email} nextPath={nextPath} onError={setError} />
          </>
        )}
      </form>

      <p className="relative mt-3 flex items-center justify-center gap-1.5 text-[10px] text-slate-600">
        <ShieldCheck className="h-3 w-3 text-mint-400/60" />
        Encrypted session · Payouts by NOWPayments
      </p>

      <p className="relative mt-3 text-center text-[12.5px] text-slate-500">
        {isSignup ? (
          <>
            Already earning?{' '}
            <Link href={loginHref} className="font-medium text-mint-300 hover:text-mint-200">
              Sign in
            </Link>
          </>
        ) : (
          <>
            New here?{' '}
            <Link href={signupHref} className="font-medium text-mint-300 hover:text-mint-200">
              Create a free account
            </Link>
          </>
        )}
      </p>
    </div>
  );
}
