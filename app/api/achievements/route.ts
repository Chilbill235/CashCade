import { handler, ok } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { getAchievements, syncAchievements } from '@/lib/achievements';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const achievements = await getAchievements(account.id);
    return ok({
      achievements,
      unlocked: achievements.filter((item) => item.unlocked).length,
      total: achievements.length,
    });
  });
}

export async function POST(req: Request) {
  return handler(async () => {
    const account = await requireAccount();
    const fresh = await syncAchievements(account.id);
    return ok({ unlocked: fresh, achievements: await getAchievements(account.id) });
  });
}
