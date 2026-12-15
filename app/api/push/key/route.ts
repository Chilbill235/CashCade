import { handler, ok } from '@/lib/api';
import { pushConfigured, pushDiagnostics } from '@/lib/push';

export const dynamic = 'force-dynamic';

/**
 * The public key this deployment is actually signing with.
 *
 * `NEXT_PUBLIC_*` values are inlined when the client bundle is built, so a key
 * rotated in Vercel without a rebuild left browsers subscribing with the old
 * key while the server signed with the new one — every send then failed 400.
 * Reading the key at runtime closes that gap: the browser always subscribes
 * with the same key the server will use.
 */
export async function GET() {
  return handler(async () =>
    ok(
      {
        // Only hand out a key when the server can actually sign with it. A
        // mismatched or missing key pair reports configured:false and no key,
        // so the browser does not subscribe to a channel that always fails.
        key: pushConfigured() ? (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '').trim() || null : null,
        configured: pushConfigured(),
        keyPair: pushDiagnostics().keyPair,
      },
      { headers: { 'cache-control': 'no-store' } },
    ),
  );
}
