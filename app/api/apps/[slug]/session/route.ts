import { handler, ok, HttpError } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { assertAccountActive } from '@/lib/account-status';
import { findOffer } from '@/lib/offers/catalog';
import {
  getAppSessionForAccount,
  partnerVerificationConnected,
  publicAppSession,
  returnVerificationEnabled,
  verificationSources,
} from '@/lib/apps';
import { one, query } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Looks up one tracked install session, the events it produced, and what is still missing. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handler(async () => {
    const account = await requireAccount();
    assertAccountActive(account);
    const { slug } = await params;
    const offer = findOffer(slug);
    if (!offer || offer.kind !== 'app_store') {
      throw new HttpError(404, 'Tracking session not found.', 'not_found');
    }
    const token = new URL(req.url).searchParams.get('token') ?? '';
    if (token.length < 10 || token.length > 200) {
      throw new HttpError(400, 'A tracking token is required.', 'token_required');
    }

    const session = await getAppSessionForAccount(account.id, slug, token);
    if (!session) throw new HttpError(404, 'That install session expired or is not yours.', 'session_not_found');

    const verifySeconds = Math.max(10, offer.verifySeconds ?? 30);
    const timing = session.clicked_at
      ? await one<{ elapsed: number }>(
          `select extract(epoch from (now() - clicked_at))::float8 as elapsed
             from app_install_sessions where id = $1`,
          [session.id],
        )
      : null;
    const elapsed = Math.max(0, Number(timing?.elapsed ?? 0));

    const required = offer.requiredEvents?.length ? offer.requiredEvents : ['install'];
    // The checklist reads exactly the sources the payout gate accepts, so it can
    // never show "ready" for evidence the verify route would reject. With no
    // partner integration those sources include return-verified store events.
    const events = await query<{ event: string; level: number | null; at: string }>(
      `select event, max(coalesce(level, 0))::int as level, max(created_at) as at
         from app_events
        where account_id = $1 and campaign = $2 and source = any($3::text[])
        group by event
        order by at asc`,
      [account.id, offer.slug, verificationSources()],
    );
    const seen = new Set(events.map((row) => row.event));

    return ok({
      session: publicAppSession(session),
      verifySeconds,
      // Server-issued remaining time keeps the client countdown immune to any
      // clock difference between the browser and the database.
      remainingSeconds: session.clicked_at ? Math.max(0, Math.ceil(verifySeconds - elapsed)) : null,
      requiredEvents: required,
      // Partner reports verify in the background; without one the user confirms
      // the install on return, so the panel must not auto-credit.
      verificationConnected: partnerVerificationConnected(),
      selfReported: returnVerificationEnabled(),
      events: events.map((row) => ({
        event: row.event,
        level: Number(row.level ?? 0) || null,
        at: new Date(row.at).toISOString(),
      })),
      missingEvents: required.filter((event) => !seen.has(event)),
    });
  });
}
