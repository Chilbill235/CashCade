import { handler, ok, assertSameOrigin } from '@/lib/api';
import { requireOwner } from '@/lib/auth';
import {
  demoPayoutsEnabled,
  paymentsConfigured,
  payoutAuthDiagnostics,
  payoutAuthProbe,
  payoutAuthState,
} from '@/lib/nowpayments';

export const dynamic = 'force-dynamic';

async function status(force: boolean) {
  const auth = await payoutAuthProbe({ force });
  return {
    demo: demoPayoutsEnabled(),
    configured: paymentsConfigured(),
    ok: auth.ok,
    error: auth.error,
    code: auth.code,
    checkedAt: new Date().toISOString(),
    env: payoutAuthDiagnostics(),
    state: await payoutAuthState(),
  };
}

export async function GET() {
  return handler(async () => {
    await requireOwner();
    return ok(await status(false));
  });
}

/** Force a fresh `/auth` check, bypassing the one-minute cache. */
export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    await requireOwner();
    return ok(await status(true));
  });
}
