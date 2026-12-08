import { handler, ok } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { getLeaderboard } from '@/lib/leaderboard';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return handler(async () => {
    const account = await requireAccount();
    const range = new URL(req.url).searchParams.get('range') === 'all' ? 'all' : 'week';
    return ok(await getLeaderboard(account.id, range));
  });
}
