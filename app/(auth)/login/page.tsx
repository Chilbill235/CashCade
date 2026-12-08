import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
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
  searchParams: Promise<{ next?: string; error?: string }>;
}) {
  const { next, error } = await searchParams;
  // Only same-origin paths are honoured, so `?next=https://evil` cannot turn
  // the auth pages into an open redirect.
  const target = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
  const account = await getSessionAccount().catch(() => null);
  if (account) redirect(target);
  const oauthError = error ? OAUTH_ERRORS[error] : null;

  return (
    <div>
      <div className="mb-8">
        <p className="label">Welcome back</p>
        <h1 className="h-display mt-2 text-3xl font-semibold">Sign in to Cashcade</h1>
        <p className="mt-2 text-sm text-slate-400">
          Signing in on a second device while another one is signed in on the same network? This page stays locked until
          you approve it there. Any other sign-in just sends the usual new-device notification.
        </p>
      </div>
      {oauthError && (
        <div role="alert" className="mb-4 rounded-xl border border-coral/30 bg-coral/10 px-4 py-3 text-sm text-coral">
          {oauthError}
        </div>
      )}
      <AuthForm mode="login" nextPath={next} googleEnabled={googleConfigured()} />
    </div>
  );
}
