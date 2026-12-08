import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/auth/auth-form';
import { getSessionAccount } from '@/lib/auth';
import { googleConfigured } from '@/lib/google';

export const metadata: Metadata = { title: 'Create account' };
export const dynamic = 'force-dynamic';

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<{ ref?: string; next?: string }>;
}) {
  const { ref, next } = await searchParams;
  const target = next && next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
  const account = await getSessionAccount().catch(() => null);
  if (account) redirect(target);

  return (
    <div>
      <div className="mb-8">
        <p className="label">Free account</p>
        <h1 className="h-display mt-2 text-3xl font-semibold">Start your cascade</h1>
        <p className="mt-2 text-sm text-slate-400">
          No card, no subscription. First crypto cashout unlocks at $10.00.
        </p>
      </div>
      <AuthForm mode="signup" referral={ref} nextPath={next} googleEnabled={googleConfigured()} />
    </div>
  );
}
