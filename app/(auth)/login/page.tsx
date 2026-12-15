import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { AuthForm } from '@/components/auth/auth-form';
import { getSessionAccount } from '@/lib/auth';
import { googleConfigured } from '@/lib/google';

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
    /** Set when a Google sign-in is waiting for another device to approve it. */
    approval?: string;
    expires?: string;
    device?: string;
    approver?: string;
    ip?: string;
  }>;
}) {
  const { next, error, approval, expires, device, approver, ip } = await searchParams;
  // Only same-origin paths are honoured, so `?next=https://evil` cannot turn
  // the auth pages into an open redirect.
  const target = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
  const account = await getSessionAccount().catch(() => null);
  if (account) redirect(target);
  const oauthError = error ? OAUTH_ERRORS[error] : null;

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

      {oauthError && (
        <div role="alert" className="mb-4 rounded-2xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {oauthError}
        </div>
      )}

      <AuthForm
        mode="login"
        nextPath={next}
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
          Signing in on a second device while another is signed in on your network? This page locks until you approve it
          there. Every other sign-in just sends a new-device alert.
        </p>
      </div>
    </div>
  );
}
