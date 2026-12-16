import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionAccount } from '@/lib/auth';
import { canAdjustBalancesFor, getAdminSummary } from '@/lib/admin';
import { canManageMaintenance } from '@/lib/maintenance';
import { AdminConsole } from '@/components/admin/admin-console';

export const metadata: Metadata = { title: 'Maintenance', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AdminMaintenancePage() {
  const account = await getSessionAccount();
  if (!account) redirect('/login?next=/dashboard/admin/maintenance');
  if (!(await canManageMaintenance(account))) redirect('/dashboard/admin');
  const summary = await getAdminSummary('', account.role);
  return (
    <AdminConsole
      initial={summary}
      section="maintenance"
      role={account.role}
      viewerId={account.id}
      canAdjustBalances={canAdjustBalancesFor(account.role)}
      canManageMaintenance
    />
  );
}
