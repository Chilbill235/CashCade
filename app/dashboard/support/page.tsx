import { redirect } from 'next/navigation';
import { getSessionAccount } from '@/lib/auth';
import { SupportShell } from '@/components/support/support-shell';

export const dynamic = 'force-dynamic';

export default async function SupportPage() {
  const account = await getSessionAccount();
  if (!account) redirect('/login');
  return <SupportShell />;
}
