import { query } from '@/lib/db';
import { paymentsConfigured, demoPayoutsEnabled } from '@/lib/nowpayments';
import { pushConfigured } from '@/lib/push';

export const dynamic = 'force-dynamic';

export async function GET() {
  let database = false;
  let latencyMs: number | null = null;
  const started = Date.now();
  try {
    await query('select 1');
    database = true;
    latencyMs = Date.now() - started;
  } catch {
    database = false;
  }

  return Response.json(
    {
      ok: database,
      database,
      latencyMs,
      providers: {
        neon: Boolean(process.env.DATABASE_URL),
        nowpayments: paymentsConfigured(),
        demoPayouts: demoPayoutsEnabled(),
        push: pushConfigured(),
      },
      time: new Date().toISOString(),
    },
    { status: database ? 200 : 503, headers: { 'cache-control': 'no-store' } },
  );
}
