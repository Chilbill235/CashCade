import type { Metadata } from 'next';
import { getSessionAccount } from '@/lib/auth';
import { getAdminSummary } from '@/lib/admin';
import { AdminConsole } from '@/components/admin/admin-console';

export const metadata: Metadata = { title: 'IP bans', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function AdminIpBansPage() {
  const account = await getSessionAccount();
  const summary = await getAdminSummary('', account?.role ?? 'user');
  return <AdminConsole initial={summary} section="ip-bans" canManageRoles={account?.role === 'owner'} />;
}
