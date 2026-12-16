import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, HttpError } from '@/lib/api';
import { requireAccount, assertNotFrozen } from '@/lib/auth';
import { claimAdBreak, getAdBreakState, startAdBreak, touchAdBreak } from '@/lib/ads';
import { getPrefs } from '@/lib/notify';
import { getAdsEnabled, getAdsSettings } from '@/lib/settings';
import { rateLimit } from '@/lib/rate-limit';
import { publish } from '@/lib/realtime';
import { getWalletSnapshot } from '@/lib/wallet';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  action: z.enum(['start', 'heartbeat', 'claim']),
  id: z.string().uuid().optional(),
});

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const [adBreak, prefs, settings] = await Promise.all([
      getAdBreakState(account.id),
      getPrefs(account.id),
      getAdsSettings(),
    ]);
    const enabled = settings.enabled;
    // `allowed` is the single answer the client needs: the owner switch AND the
    // user's own preference must both be on. `sponsoredAds` is echoed back so
    // the settings screen and the ads surfaces can never disagree about which
    // value the server actually has.
    const sponsoredAds = prefs.sponsored_ads !== false;
    return ok(
      {
        adBreak,
        enabled,
        allowed: enabled && sponsoredAds,
        sponsoredAds,
        monetag: {
          zoneId: settings.monetagZoneId,
          sdkUrl: settings.monetagSdkUrl,
          clickUrl: settings.monetagClickUrl,
          configured: Boolean(settings.monetagZoneId && settings.monetagSdkUrl),
          clickConfigured: Boolean(settings.monetagClickUrl || (settings.monetagZoneId && settings.monetagSdkUrl)),
        },
      },
      { headers: { 'cache-control': 'no-store' } },
    );
  });
}

/**
 * One endpoint for the sponsored break lifecycle:
 *   start      → open a break (30s, reward state for today)
 *   heartbeat  → the break is still on screen (visibility proof)
 *   claim      → pay, only after the full duration with a fresh heartbeat
 */
export async function POST(req: Request) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    const body = bodySchema.parse(await readJson(req));

    if (body.action === 'start') {
      assertNotFrozen(account);
      await rateLimit(`ad-start:${account.id}`, 30, 600);
      // The user's preference is authoritative: with sponsored breaks off there
      // is no break and no reward, even if the client still asks for one.
      if (!(await getAdsEnabled())) {
        throw new HttpError(503, 'Sponsored breaks are paused right now. Payouts and offers are unaffected.', 'ads_paused');
      }
      const prefs = await getPrefs(account.id);
      if (prefs.sponsored_ads === false) {
        throw new HttpError(403, 'Sponsored breaks are turned off in your settings.', 'ads_disabled');
      }
      return ok({ adBreak: await startAdBreak(account.id) });
    }

    if (!body.id) {
      return ok({ error: 'Missing ad break id.' }, { status: 400 });
    }

    if (body.action === 'heartbeat') {
      await rateLimit(`ad-beat:${account.id}`, 900, 600);
      return ok({ alive: await touchAdBreak(account.id, body.id) });
    }

    assertNotFrozen(account);
    await rateLimit(`ad-claim:${account.id}`, 20, 600);
    const result = await claimAdBreak(account.id, body.id);
    if (result.cents > 0) {
      await publish(account.id, 'wallet', {
        reason: 'ad_break',
        cents: result.cents,
        balanceCents: result.balanceCents,
      });
    }
    const snapshot = await getWalletSnapshot(account.id);
    return ok({ result, adBreak: await getAdBreakState(account.id), snapshot });
  });
}
