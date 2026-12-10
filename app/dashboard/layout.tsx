import { redirect } from 'next/navigation';
import { getSessionAccount } from '@/lib/auth';
import { getWalletSnapshot } from '@/lib/wallet';
import { LiveProvider } from '@/components/live-provider';
import { DashboardShell } from '@/components/dashboard/shell';

export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const account = await getSessionAccount();
  if (!account) redirect('/login?next=/dashboard');
  if (account.status === 'banned') redirect('/suspended');

  const snapshot = await getWalletSnapshot(account.id);

  return (
    <LiveProvider initial={snapshot}>
      <DashboardShell
        account={{
          id: account.id,
          username: account.username,
          email: account.email,
          referralCode: account.referral_code,
          role: account.role,
          status: account.status,
          statusReason: account.status_reason,
          statusUntil: account.status_until,
        }}
      >
        {children}
      </DashboardShell>
    </LiveProvider>
  );
}
