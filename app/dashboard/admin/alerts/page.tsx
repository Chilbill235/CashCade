import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionAccount } from '@/lib/auth';
import { getAdminSummary } from '@/lib/admin';
import { AdminConsole } from '@/components/admin/admin-console';
import { canManageMaintenance } from '@/lib/maintenance';

export const metadata: Metadata = { title: 'Owner alerts', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AdminAlertsPage() {
  const account = await getSessionAccount();
  if (account?.role !== 'owner') redirect('/dashboard/admin');
  const summary = await getAdminSummary('', account.role);
  const canMaintenance = await canManageMaintenance(account);
  return (
    <AdminConsole
      initial={summary}
      section="alerts"
      canManageRoles={account?.role === 'owner'}
      canManageMaintenance={canMaintenance}
    />
  );
}
