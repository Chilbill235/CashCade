import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { KeyRound } from '@/components/icons';
import { ForgotPasswordForm } from '@/components/auth/forgot-password-form';
import { getSessionAccount } from '@/lib/auth';

export const metadata: Metadata = { title: 'Forgot password' };
export const dynamic = 'force-dynamic';

export default async function ForgotPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; email?: string }>;
}) {
  const { next, email } = await searchParams;
  const target = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
  const account = await getSessionAccount().catch(() => null);
  if (account) redirect(target);
  const safeEmail = typeof email === 'string' ? email.slice(0, 200) : '';

  return (
    <div>
      <div className="mb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-mint-400/20 bg-mint-400/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-mint-300">
          <KeyRound className="h-3 w-3" /> Account recovery
        </span>
        <h1 className="h-display mt-3 text-[1.75rem] font-semibold leading-tight sm:text-3xl">
          Reset your <span className="text-gradient">password</span>
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
          We&apos;ll email you a single-use link to a standalone reset page, then return you to sign in.
        </p>
      </div>
      <ForgotPasswordForm nextPath={next} initialEmail={safeEmail} />
    </div>
  );
}
