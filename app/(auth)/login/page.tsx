import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { AuthForm } from '@/components/auth/auth-form';
import { getSessionAccount } from '@/lib/auth';
import { googleConfigured } from '@/lib/google';

const OAUTH_ERRORS: Record<string, string> = {
  google_unavailable: 'Google sign-in is not configured on this deployment yet.',
  google_cancelled: 'Google sign-in was cancelled.',
  google_state: 'That Google sign-in link expired. Please try again.',
  google_failed: 'Google sign-in could not be completed. Please try again.',
  google_unverified: 'That Google account does not have a verified email address.',
  google_2fa_required:
    'This account has authenticator 2FA enabled. Sign in with email and password, then enter your 2FA code.',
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
  }>;
}) {
  const { next, error, reset, email, approval, expires, device, approver, ip } = await searchParams;
  const target = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
  const account = await getSessionAccount().catch(() => null);
  if (account) redirect(target);
  const oauthError = error ? (OAUTH_ERRORS[error] ?? 'Sign-in could not be completed. Please try again.') : null;
  const banner = reset === 'success';
  const prefillEmail = typeof email === 'string' ? email.slice(0, 200) : '';
  const signupHref = next && next.startsWith('/') && !next.startsWith('//') ? `/signup?next=${encodeURIComponent(next)}` : '/signup';
  const forgotHref = `/forgot-password${next ? `?next=${encodeURIComponent(next)}` : ''}${prefillEmail ? `${next ? '&' : '?'}email=${encodeURIComponent(prefillEmail)}` : ''}`;

  return (
    <div>
      <div className="mb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-mint-400/20 bg-mint-400/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-mint-300">
          <span className="h-1.5 w-1.5 rounded-full bg-mint-400 animate-blink" />
          Welcome back
        </span>
        <h1 className="h-display mt-3 text-[1.75rem] font-semibold leading-tight sm:text-3xl">
          Sign in to <span className="text-gradient">Cashcade</span>
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
          Pick up your balance, offers and payouts right where you left off.
        </p>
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
        <div role="alert" className="mb-4 rounded-2xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {oauthError}
        </div>
      )}

      <AuthForm
        mode="login"
        nextPath={next}
        initialEmail={prefillEmail}
        googleEnabled={googleConfigured()}
        pendingApproval={
          approval && expires
            ? { token: approval, expiresAt: expires, deviceLabel: device ?? null, approverLabel: approver ?? null, ip: ip ?? null }
            : null
        }
      />

      <div className="mt-5 flex items-start gap-2.5 rounded-2xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-mint-400/70" />
        <p className="text-[11px] leading-relaxed text-slate-500">
          If 2FA is on, you&apos;ll enter your authenticator or backup code on a dedicated step instead of a device-approval
          popup. Without 2FA, signing in from a second device on your network may wait for approval.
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
