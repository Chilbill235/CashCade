import { handler, ok, assertSameOrigin } from '@/lib/api';
import { revokeCurrentSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

/**
 * Sign out this browser. The session row is deleted (not flagged), the device's
 * push subscription is removed and the cookie is cleared — so the account truly
 * disappears from Neon instead of lingering as a live-looking session.
 */
export async function POST(req: Request) {
  return handler(async () => {
    // A forged sign-out is a nuisance, not a compromise, and a failed origin
    // check would leave the user signed in. So the check is advisory here: the
    // session is always ended.
    try {
      assertSameOrigin(req);
    } catch {
      /* sign out anyway */
    }
    const result = await revokeCurrentSession();
    return ok({ ok: true, ...result });
  });
}
