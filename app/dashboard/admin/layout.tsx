import { redirect } from 'next/navigation';
import { canModerate, getSessionAccount } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const account = await getSessionAccount();
  if (!account) redirect('/login?next=/dashboard/admin');
  if (!canModerate(account)) redirect('/dashboard');
  return <>{children}</>;
}
