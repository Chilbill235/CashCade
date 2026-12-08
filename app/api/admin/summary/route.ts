import { handler, ok } from '@/lib/api';
import { requireModerator } from '@/lib/auth';
import { getAdminSummary } from '@/lib/admin';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  return handler(async () => {
    const admin = await requireModerator();
    const { searchParams } = new URL(req.url);
    return ok(await getAdminSummary(searchParams.get('q') ?? '', admin.role));
  });
}
