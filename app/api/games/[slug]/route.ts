import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { requireAccount, assertNotFrozen } from '@/lib/auth';
import { assertIpAllowed } from '@/lib/moderation';
import { assertNetworkAllowed, assertSessionDeviceAllowed } from '@/lib/device';
import { rateLimit } from '@/lib/rate-limit';
import { findOffer } from '@/lib/offers/catalog';
import { startOffer, submitOffer } from '@/lib/offers/service';
import { getWalletSnapshot } from '@/lib/wallet';
import { getGameState, recordGameLevel, startGameSession } from '@/lib/games';
import { query } from '@/lib/db';

export const dynamic = 'force-dynamic';

const schema = z.object({
  action: z.enum(['start', 'state', 'event', 'complete']),
  sessionId: z.string().trim().max(80).optional(),
  level: z.number().int().min(1).max(50).optional(),
});

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handler(async () => {
    const account = await requireAccount();
    const { slug } = await params;
    const offer = findOffer(slug);
    if (!offer || offer.kind !== 'game') throw new HttpError(404, 'Game not found.', 'not_found');
    const row = await query<{ tracking_id: string }>(
      `select tracking_id
         from app_events
        where account_id = $1 and campaign = $2 and source = 'game' and tracking_id is not null
        order by created_at desc limit 1`,
      [account.id, slug],
    );
    if (!row.length) return ok({ state: null });
    const state = await getGameState(account.id, slug, row[0].tracking_id).catch(() => null);
    return ok({ state });
  });
}

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    assertNotFrozen(account);
    const ip = clientIp(req);
    const ua = userAgent(req);
    await assertIpAllowed(ip);
    await assertSessionDeviceAllowed(account.id);
    await assertNetworkAllowed(ip);
    await rateLimit(`game:${account.id}`, 120, 600);

    const { slug } = await params;
    const offer = findOffer(slug);
    if (!offer || offer.kind !== 'game' || !offer.game) {
      throw new HttpError(404, 'Game not found.', 'not_found');
    }
    const body = schema.parse(await readJson(req));

    if (body.action === 'start') {
      await startOffer(account, slug, 'game', { ip, userAgent: ua });
      const state = await startGameSession(account.id, slug, offer);
      return ok({ state });
    }

    if (!body.sessionId) throw new HttpError(400, 'A game session is required.', 'session_required');

    if (body.action === 'state') {
      return ok({ state: await getGameState(account.id, slug, body.sessionId) });
    }

    if (body.action === 'event') {
      if (!body.level) throw new HttpError(400, 'A level number is required.', 'level_required');
      return ok({ state: await recordGameLevel(account.id, slug, body.sessionId, body.level) });
    }

    // complete: the required install/open/level events must already exist.
    const state = await getGameState(account.id, slug, body.sessionId);
    if (!state.completed) {
      throw new HttpError(
        425,
        `Still missing: ${state.missingEvents.join(', ') || 'required game events'}.`,
        'game_not_complete',
      );
    }
    const result = await submitOffer({
      account,
      offerSlug: slug,
      answers: {},
      elapsedMs: Math.max(0, Date.now() - Date.now()),
      ip,
      userAgent: ua,
      authoritative: true,
      payoutCents: offer.payoutCents,
    });
    const snapshot = await getWalletSnapshot(account.id);
    return ok({ result, snapshot, state });
  });
}
