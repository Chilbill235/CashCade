import { handler, ok, assertSameOrigin } from '@/lib/api';
import { revokeCurrentSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    await revokeCurrentSession();
    return ok({ ok: true });
  });
}
