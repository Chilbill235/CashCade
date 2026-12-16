import { handler, ok } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { getSupportAnalytics, requireStaffRole } from '@/lib/support';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    requireStaffRole(account);
    const analytics = await getSupportAnalytics();
    return ok({ analytics });
  });
}
