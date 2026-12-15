import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionAccount } from '@/lib/auth';
import { SuspendedSignedOut, SuspendedView } from '@/components/auth/suspended-view';

export const metadata: Metadata = { title: 'Account unavailable', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function SuspendedPage({
  searchParams,
}: {
  searchParams: Promise<{ state?: string; reason?: string; until?: string }>;
}) {
  const account = await getSessionAccount().catch(() => null);
  const query = await searchParams;
  const blocked = query.state === 'blocked';

  if (!account) {
    return (
      <SuspendedSignedOut
        state={query.state ?? null}
        reason={query.reason ?? null}
        until={query.until ?? null}
      />
    );
  }
  if (account.status === 'active' && !blocked) redirect('/dashboard');

  return (
    <SuspendedView
      account={{
        username: account.username,
        email: account.email,
        status: account.status,
        statusReason: account.status_reason,
        statusUntil: account.status_until,
        
      }}
      state={query.state ?? null}
      reason={query.reason ?? null}
    />
  );
}
