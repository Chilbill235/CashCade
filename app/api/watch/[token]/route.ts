import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { requireAccount, assertNotFrozen } from '@/lib/auth';
import { assertIpAllowed } from '@/lib/moderation';
import { assertNetworkAllowed, assertSessionDeviceAllowed } from '@/lib/device';
import {
  claimVideoCompletion,
  finishVideoSession,
  getVideoSessionByToken,
  recordVideoHeartbeat,
  releaseVideoSession,
  videoRewardCents,
} from '@/lib/video';
import { findOffer } from '@/lib/offers/catalog';
import { one } from '@/lib/db';
import { submitOffer } from '@/lib/offers/service';
import { getWalletSnapshot } from '@/lib/wallet';
import { rateLimit } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const schema = z.object({
  position: z.number().min(0).max(86_400),
  playing: z.boolean(),
});

export async function POST(req: Request, { params }: { params: Promise<{ token: string }> }) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    assertNotFrozen(account);
    const ip = clientIp(req);
    await assertIpAllowed(ip);
    await assertSessionDeviceAllowed(account.id);
    await assertNetworkAllowed(ip);
    // One heartbeat per second is the normal cadence now, so the ceiling has to
    // sit above 1/s to leave room for retries and the first beat after play.
    await rateLimit(`watch:${account.id}`, 900, 300);

    const { token } = await params;
    const session = await getVideoSessionByToken(token);
    if (!session || session.account_id !== account.id) {
      throw new HttpError(404, 'Watch session not found.', 'session_not_found');
    }

    const body = schema.parse(await readJson(req));
    const progress = await recordVideoHeartbeat(token, body.position, body.playing);
    if (!progress) throw new HttpError(404, 'Watch session not found.', 'session_not_found');

    if (progress.completed) {
      // A crash between the atomic claim and the credit leaves the session in
      // `completing` with nothing paid, and the page would then say "already
      // credited" forever. Long enough after the claim to be abandoned: either
      // close it out if the payout did land, or release it so this same player
      // can finish the watch. A live claim is only a second old, so skip those.
      const claimedAt = session.completed_at ? new Date(session.completed_at).getTime() : 0;
      if (session.status === 'completing' && Date.now() - claimedAt > 30_000) {
        const paid = await one<{ paid: boolean }>(
          `select exists(
             select 1 from offer_progress
              where account_id = $1 and offer_id = $2 and status = 'completed' and completed_at >= current_date
           ) as paid`,
          [account.id, String(session.offer_id)],
        ).catch(() => null);
        if (paid?.paid) {
          await finishVideoSession(session.id);
          return ok({ progress, completed: true });
        }
        await releaseVideoSession(session.id);
        return ok({ progress: { ...progress, completed: false }, retry: true });
      }
      return ok({ progress, completed: true });
    }

    if (!progress.ready) {
      return ok({ progress });
    }

    // Ready means the server-side clock and the player both agree. Claim the
    // session atomically before crediting so concurrent heartbeats cannot pay
    // the same watch twice.
    const claimed = await claimVideoCompletion(token);
    if (!claimed) {
      return ok({ progress: { ...progress, completed: true } });
    }

    try {
      const offer = findOffer(String(session.offer_id));
      if (!offer) throw new HttpError(404, 'Offer not found.', 'offer_not_found');

      const result = await submitOffer({
        account,
        offerSlug: offer.slug,
        answers: {},
        elapsedMs: Math.max(progress.wallSeconds, progress.requiredSeconds) * 1000,
        ip,
        userAgent: userAgent(req),
        // Computed from the length stored on the session, never from the client.
        payoutCents: videoRewardCents(Number(session.required_seconds)),
      });
      await finishVideoSession(claimed.id);
      const snapshot = await getWalletSnapshot(account.id);
      return ok({ progress: { ...progress, completed: true }, result, snapshot });
    } catch (error) {
      await releaseVideoSession(claimed.id).catch(() => undefined);
      throw error;
    }
  });
}
