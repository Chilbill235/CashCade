import type { Metadata } from 'next';
import { KeyRound } from '@/components/icons';
import { ResetPasswordForm } from '@/components/auth/reset-password-form';
import { getPasswordResetInfo } from '@/lib/password-reset';

export const metadata: Metadata = { title: 'Reset password', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

function maskEmail(email: string | null | undefined): string | null {
  if (!email) return null;
  const [name, domain] = email.split('@');
  if (!name || !domain) return null;
  const head = name.slice(0, Math.min(2, name.length));
  return `${head}${'•'.repeat(Math.max(2, Math.min(6, name.length - head.length)))}@${domain}`;
}

export default async function ResetPasswordPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ next?: string }>;
}) {
  const { token } = await params;
  const { next } = await searchParams;
  const info = await getPasswordResetInfo(token).catch(() => null);
  const nextPath = next && next.startsWith('/') && !next.startsWith('//') ? next : undefined;

  return (
    <div>
      <div className="mb-6">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-mint-400/20 bg-mint-400/[0.08] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-mint-300">
          <KeyRound className="h-3 w-3" /> Password reset
        </span>
        <h1 className="h-display mt-3 text-[1.75rem] font-semibold leading-tight sm:text-3xl">
          Create a new <span className="text-gradient">password</span>
        </h1>
        <p className="mt-1.5 text-[13px] leading-relaxed text-slate-400">
          Set your password, then sign back in to the same login tab.
        </p>
      </div>
      <ResetPasswordForm
        token={token}
        nextPath={nextPath}
        emailHint={maskEmail(info?.email)}
        valid={Boolean(info?.valid)}
        invalidReason={info?.valid ? null : (info?.reason as 'missing' | 'expired' | 'used') ?? 'missing'}
      />
    </div>
  );
}
