import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionAccount } from '@/lib/auth';
import { getWalletSnapshot } from '@/lib/wallet';
import { LiveProvider } from '@/components/live-provider';
import { DashboardShell } from '@/components/dashboard/shell';
import { MaintenanceScreen } from '@/components/maintenance-gate';
import { getMaintenanceSettings, isMaintenanceBypass } from '@/lib/maintenance';
import { supportSiteName } from '@/lib/support';
import { GlobalNotificationActionSheet } from '@/components/notifications/GlobalNotificationActionSheet';

export const metadata: Metadata = {
  title: { default: 'Dashboard', template: '%s · Cashcade' },
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const account = await getSessionAccount();
  if (!account) redirect('/login?next=/dashboard');
  // Banned and suspended accounts are locked out of the dashboard. Frozen and
  // timeout accounts keep read-only access with a banner in the shell.
  if (account.status === 'banned') redirect('/suspended?state=banned');
  if (account.status === 'suspended') redirect('/suspended?state=suspended');

  // Server-side page guard: regular accounts and junior moderators see the
  // maintenance screen before any dashboard data is rendered.
  const maintenance = await getMaintenanceSettings();
  if (maintenance.enabled && !(await isMaintenanceBypass(account, maintenance))) {
    return <MaintenanceScreen settings={maintenance} />;
  }

  const snapshot = await getWalletSnapshot(account.id);
  const siteName = supportSiteName();

  return (
    <LiveProvider initial={snapshot}>
      <DashboardShell
        siteName={siteName}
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
        maintenanceOn={maintenance.enabled}
      >
        {children}
      </DashboardShell>
      <GlobalNotificationActionSheet />
    </LiveProvider>
  );
}
