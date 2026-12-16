import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getSessionAccount } from '@/lib/auth';
import { canAdjustBalancesFor, getAdminSummary } from '@/lib/admin';
import { AdminConsole } from '@/components/admin/admin-console';
import { canManageMaintenance } from '@/lib/maintenance';

export const metadata: Metadata = { title: 'Promo emails · Staff console', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AdminEmailsPage() {
  const account = await getSessionAccount();
  if (!account || (account.role !== 'owner' && account.role !== 'admin')) redirect('/dashboard/admin');
  const summary = await getAdminSummary('', account.role);
  const canMaintenance = await canManageMaintenance(account);
  return (
    <AdminConsole
      initial={summary}
      section="emails"
      role={account.role}
      viewerId={account.id}
      canAdjustBalances={canAdjustBalancesFor(account.role)}
      canManageMaintenance={canMaintenance}
    />
  );
}
