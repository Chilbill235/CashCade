import { handler, ok } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { deliveryStats, recentDeliveries, pushConfigured } from '@/lib/push';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const [deliveries, stats] = await Promise.all([recentDeliveries(account.id, 30), deliveryStats(account.id)]);
    return ok({ deliveries, stats, configured: pushConfigured() });
  });
}
