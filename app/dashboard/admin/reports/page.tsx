import type { Metadata } from 'next';
import { getSessionAccount } from '@/lib/auth';
import { getAdminSummary } from '@/lib/admin';
import { AdminConsole } from '@/components/admin/admin-console';

export const metadata: Metadata = { title: 'Fraud reports', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AdminReportsPage() {
  const account = await getSessionAccount();
  const summary = await getAdminSummary('', account?.role ?? 'user');
  return <AdminConsole initial={summary} section="reports" canManageRoles={account?.role === 'owner'} />;
}
