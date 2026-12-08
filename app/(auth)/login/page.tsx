import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/auth/auth-form';
import { getSessionAccount } from '@/lib/auth';

export const metadata: Metadata = { title: 'Sign in' };
export const dynamic = 'force-dynamic';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const account = await getSessionAccount().catch(() => null);
  if (account) redirect('/dashboard');
  const { next } = await searchParams;

  return (
    <div>
      <div className="mb-8">
        <p className="label">Welcome back</p>
        <h1 className="h-display mt-2 text-3xl font-semibold">Sign in to Cashcade</h1>
        <p className="mt-2 text-sm text-slate-400">
          New device? We send a notification and log it in your session history.
        </p>
      </div>
      <AuthForm mode="login" nextPath={next} />
    </div>
  );
}
