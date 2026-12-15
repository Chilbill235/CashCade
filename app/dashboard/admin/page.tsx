import type { Metadata } from 'next';
import { getSessionAccount } from '@/lib/auth';
import { getAdminSummary } from '@/lib/admin';
import { AdminConsole } from '@/components/admin/admin-console';
import { canManageMaintenance } from '@/lib/maintenance';

export const metadata: Metadata = { title: 'Owner console', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AdminOverviewPage() {
  const account = await getSessionAccount();
  const summary = await getAdminSummary('', account?.role ?? 'user');
  const canMaintenance = account ? await canManageMaintenance(account) : false;
  return (
    <AdminConsole
      initial={summary}
      section="overview"
      canManageRoles={account?.role === 'owner'}
      canManageMaintenance={canMaintenance}
    />
  );
}
