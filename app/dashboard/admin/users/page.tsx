import type { Metadata } from 'next';
import { getSessionAccount } from '@/lib/auth';
import { getAdminSummary } from '@/lib/admin';
import { AdminConsole } from '@/components/admin/admin-console';

export const metadata: Metadata = { title: 'Users · Owner console', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AdminUsersPage() {
  const account = await getSessionAccount();
  const summary = await getAdminSummary('', account?.role ?? 'user');
  return <AdminConsole initial={summary} section="users" canManageRoles={account?.role === 'owner'} />;
}
