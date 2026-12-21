import type { Metadata } from 'next';
import Link from 'next/link';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AlertTriangle, CheckCircle2, ShieldCheck } from '@/components/icons';
import { AuthForm } from '@/components/auth/auth-form';
import { GoogleTwoFactorGate } from '@/components/auth/google-two-factor-gate';
import { getSessionAccount } from '@/lib/auth';
import { readPayload } from '@/lib/crypto';
import { GOOGLE_2FA_COOKIE, googleConfigured } from '@/lib/google';
import { supportSiteName } from '@/lib/support';
import { telegramWebhookConfigured } from '@/lib/telegram-otp';

const OAUTH_ERRORS: Record<string, string> = {
  google_unavailable: 'Google sign-in is not configured on this deployment yet.',
  google_cancelled: 'Google sign-in was cancelled.',
  google_state: 'That Google sign-in link expired. Please try again.',
  google_failed: 'Google sign-in could not be completed. Please try again.',
  google_unverified: 'That Google account does not have a verified email address.',
};

export const metadata: Metadata = { title: 'Sign in' };
export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string;
    error?: string;
    reset?: string;
    email?: string;
    tab?: string;
    /** Set when a Google sign-in is waiting for another device to approve it. */
    approval?: string;
    expires?: string;
    device?: string;
    approver?: string;
    ip?: string;
    /** Set after Google verified the email but the account needs its 2FA code. */
    google_2fa?: string;
    /** Windows desktop app: always show sign-in again, pre-filled from the saved account. */
    desktop?: string;
  }>;
}) {
  const { next, error, reset, email, approval, expires, device, approver, ip, google_2fa, desktop } = await searchParams;
  const desktopApp = desktop === '1';
  const target = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
  const account = await getSessionAccount().catch(() => null);
  if (account) redirect(target);

  const store = await cookies();
  const challenge = readPayload<{ kind?: string; email?: string }>(
    store.get(GOOGLE_2FA_COOKIE)?.value ?? '',
  );
  const googleTwoFactor =
    challenge?.kind === 'google_2fa' && typeof challenge.email === 'string' ? { email: challenge.email } : null;
  const oauthError = error
    ? (OAUTH_ERRORS[error] ?? 'Sign-in could not be completed. Please try again.')
    : google_2fa === '1' && !googleTwoFactor
      ? 'Your Google sign-in expired. Please try again.'
      : null;
  const banner = reset === 'success';
  const prefillEmail = typeof email === 'string' ? email.slice(0, 200) : '';
  const signupHref = next && next.startsWith('/') && !next.startsWith('//') ? `/signup?next=${encodeURIComponent(next)}` : '/signup';
  const forgotHref = `/forgot-password${next ? `?next=${encodeURIComponent(next)}` : ''}${prefillEmail ? `${next ? '&' : '?'}email=${encodeURIComponent(prefillEmail)}` : ''}`;
  const siteName = supportSiteName();

  // Google already verified the email. Show only the code-entry screen — no
  // sign-in form, tabs, marketing cards or login prompt behind it.
  if (googleTwoFactor) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center">
        <GoogleTwoFactorGate email={googleTwoFactor.email} />
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-mint-400/20 bg-mint-400/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-mint-300">
            <span className="h-1.5 w-1.5 rounded-full bg-mint-400 animate-blink" />
            Welcome back
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500">
            <ShieldCheck className="h-3 w-3 text-mint-400/60" /> Encrypted sign-in
          </span>
          {desktopApp && (
            <span className="inline-flex items-center gap-1 rounded-full border border-mint-400/25 bg-mint-400/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-mint-300">
              Windows app
            </span>
          )}
        </div>
        <h1 className="h-display mt-3 text-[2.05rem] font-semibold leading-[1.08] tracking-tight sm:text-[2.35rem]">
          {desktopApp && prefillEmail ? 'Welcome back to ' : 'Sign in to '}
          <span className="text-gradient">{siteName}</span>
        </h1>
        <p className="mt-2 max-w-md text-[13px] leading-relaxed text-slate-400">
          {desktopApp
            ? 'Cashcade signed you out when you closed the app. Verify with your password and 2FA if enabled to continue.'
            : 'Your balance, offers and payouts are waiting right where you left off.'}
        </p>
        {desktopApp && prefillEmail && (
          <p className="mt-3 flex items-start gap-2 rounded-2xl border border-mint-400/20 bg-mint-400/[0.06] px-3.5 py-2.5 text-[11.5px] leading-relaxed text-mint-200">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-mint-300" />
            Saved account ready: <span className="font-semibold">{prefillEmail}</span>. Enter your password or 2FA code to continue.
          </p>
        )}
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[
            ['$10', 'First cashout'],
            ['Instant', 'Offer credits'],
            ['Crypto', 'Payouts'],
          ].map(([value, label]) => (
            <div
              key={label}
              className="rounded-xl border border-white/[0.06] bg-white/[0.025] px-2 py-2.5 text-center"
            >
              <p className="num text-sm font-semibold text-white">{value}</p>
              <p className="mt-0.5 text-[10px] text-slate-500">{label}</p>
            </div>
          ))}
        </div>
      </div>

      {banner && (
        <div
          role="status"
          className="mb-4 flex items-start gap-2.5 rounded-2xl border border-mint-400/25 bg-mint-400/[0.07] px-3.5 py-3 text-[12.5px] leading-relaxed text-mint-200 animate-pop-in"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-mint-300" />
          <span>Password updated. Sign in with your new password — your email is filled in below.</span>
        </div>
      )}

      {oauthError && (
        <div
          role="alert"
          className="mb-4 flex items-start gap-2.5 rounded-2xl border border-coral/30 bg-coral/[0.08] px-3.5 py-3 text-[12.5px] leading-relaxed text-coral animate-pop-in"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{oauthError}</span>
        </div>
      )}

      <AuthForm
        mode="login"
        nextPath={next}
        initialEmail={prefillEmail}
        googleEnabled={googleConfigured()}
        telegramEnabled={telegramWebhookConfigured()}
        pendingApproval={
          approval && expires
            ? { token: approval, expiresAt: expires, deviceLabel: device ?? null, approverLabel: approver ?? null, ip: ip ?? null }
            : null
        }
      />

      <div className="mt-4 flex items-start gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-mint-400/70" />
        <p className="text-[11px] leading-relaxed text-slate-500">
          2FA accounts get a dedicated security-code screen. Other new devices may wait for approval from a device that
          is already signed in.
        </p>
      </div>

      {!banner && (
        <p className="mt-3 text-center text-[11px] text-slate-600">
          Forgot it?{' '}
          <Link href={forgotHref} className="font-medium text-mint-300/90 hover:text-mint-200">
            Reset your password
          </Link>
          {' · '}
          <Link href={signupHref} className="font-medium text-slate-400 hover:text-slate-200">
            Create account
          </Link>
        </p>
      )}
    </div>
  );
}
