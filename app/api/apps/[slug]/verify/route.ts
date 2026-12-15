import { z } from 'zod';
import { handler, ok, readJson, assertSameOrigin, clientIp, userAgent, HttpError } from '@/lib/api';
import { requireAccount, assertNotFrozen } from '@/lib/auth';
import { assertIpAllowed } from '@/lib/moderation';
import { assertNetworkAllowed, assertSessionDeviceAllowed } from '@/lib/device';
import { findOffer } from '@/lib/offers/catalog';
import {
  getAppSessionForAccount,
  markAppSessionVerified,
  publicAppSession,
  recordReturnVerifiedEvents,
  returnVerificationEnabled,
  verificationSources,
} from '@/lib/apps';
import { submitOffer } from '@/lib/offers/service';
import { getWalletSnapshot } from '@/lib/wallet';
import { one, query } from '@/lib/db';
import { rateLimit } from '@/lib/rate-limit';
import { raiseOwnerAlert } from '@/lib/alerts';
import { formatCents } from '@/lib/format';

export const dynamic = 'force-dynamic';

const schema = z.object({ token: z.string().trim().min(10).max(200) });

export async function POST(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handler(async () => {
    assertSameOrigin(req);
    const account = await requireAccount();
    assertNotFrozen(account);
    const ip = clientIp(req);
    await assertIpAllowed(ip);
    await assertSessionDeviceAllowed(account.id);
    await assertNetworkAllowed(ip);
    await rateLimit(`app-verify:${account.id}`, 20, 600);

    const { slug } = await params;
    const offer = findOffer(slug);
    if (!offer || offer.kind !== 'app_store') {
      throw new HttpError(404, 'This is not a tracked App Store offer.', 'not_found');
    }

    const body = schema.parse(await readJson(req));
    const session = await getAppSessionForAccount(account.id, slug, body.token);
    if (!session) throw new HttpError(404, 'Install session not found. Start the offer again.', 'session_not_found');

    if (session.verified_at) {
      return ok({ alreadyVerified: true, session: publicAppSession(session) });
    }
    if (!session.clicked_at) {
      throw new HttpError(
        425,
        'Open the tracked App Store link first. The install is only counted after the store redirect.',
        'store_not_opened',
      );
    }

    const verifySeconds = Math.max(10, offer.verifySeconds ?? 30);
    const timing = await one<{ elapsed: number }>(
      `select extract(epoch from (now() - clicked_at))::float8 as elapsed
         from app_install_sessions where id = $1`,
      [session.id],
    );
    const elapsedSeconds = Math.max(0, Number(timing?.elapsed ?? 0));
    if (elapsedSeconds < verifySeconds) {
      throw new HttpError(
        425,
        `Give the App Store ${Math.ceil(verifySeconds - elapsedSeconds)} more seconds, then check again.`,
        'verify_too_soon',
      );
    }

    const required = offer.requiredEvents?.length ? offer.requiredEvents : ['install'];
    const returnVerification = returnVerificationEnabled();

    // Evidence, not elapsed time, unlocks the payout. Signed SDK reports and
    // partner postbacks always count. When this deployment has no partner
    // integration at all, the tracked store click plus this return visit (after
    // the settle window) are the only signals that can exist, so they are
    // recorded as return-verified instead of leaving the offer unwinnable.
    const reported = await query<{ event: string; level: number | null }>(
      `select event, max(coalesce(level, 0))::int as level
         from app_events
        where account_id = $1 and campaign = $2 and source = any($3::text[])
        group by event`,
      [account.id, offer.slug, verificationSources()],
    );
    const seen = new Set(reported.map((row) => row.event));
    let missing = required.filter((event) => !seen.has(event));

    if (missing.length && returnVerification) {
      await recordReturnVerifiedEvents({
        accountId: account.id,
        campaign: offer.slug,
        trackingId: session.id,
        events: missing,
        ip,
      });
      missing = [];
    }

    if (missing.length) {
      throw new HttpError(
        425,
        `The app has not reported ${missing.join(' and ')} yet. Install it, open it once, then check again.`,
        'install_not_reported',
      );
    }

    const result = await submitOffer({
      account,
      offerSlug: slug,
      answers: {},
      elapsedMs: Math.round(Math.max(elapsedSeconds, verifySeconds) * 1000),
      ip,
      userAgent: userAgent(req),
    });

    const verifiedAt = await markAppSessionVerified(session.id, 'return', {
      events: required,
      reported: required,
      selfReported: returnVerification,
    });
    await raiseOwnerAlert({
      kind: 'app_install',
      severity: 'success',
      title: `App install verified · ${offer.brand}`,
      body: `${account.username} completed the tracked ${offer.brand} install for ${formatCents(offer.payoutCents)}${
        returnVerification ? ' (return-verified)' : ''
      }.`,
      url: '/dashboard/admin/users',
      accountId: account.id,
      meta: {
        actor: account.username,
        actorId: account.id,
        action: 'app_install_verified',
        offer: offer.brand,
        payoutCents: offer.payoutCents,
        returnVerified: Boolean(returnVerification),
      },
      dedupeKey: `app-verify:${session.id}`,
    });

    const snapshot = await getWalletSnapshot(account.id);
    return ok({
      result,
      snapshot,
      // Use the database timestamp, not Node's clock (Neon can run ahead).
      session: publicAppSession({ ...session, verified_at: verifiedAt ?? new Date() }),
    });
  });
}
