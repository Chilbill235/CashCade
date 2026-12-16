import type { Metadata } from 'next';
import { getSessionAccount } from '@/lib/auth';
import { canAdjustBalancesFor, getAdminSummary } from '@/lib/admin';
import { AdminConsole } from '@/components/admin/admin-console';
import { canManageMaintenance } from '@/lib/maintenance';

export const metadata: Metadata = { title: 'Staff console', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AdminOverviewPage() {
  const account = await getSessionAccount();
  const summary = await getAdminSummary('', account?.role ?? 'user');
  const canMaintenance = account ? await canManageMaintenance(account) : false;
  return (
    <AdminConsole
      initial={summary}
      section="overview"
      role={account?.role ?? 'user'}
      viewerId={account?.id}
      canAdjustBalances={canAdjustBalancesFor(account?.role)}
      canManageMaintenance={canMaintenance}
    />
  );
}
