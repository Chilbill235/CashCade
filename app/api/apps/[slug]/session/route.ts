import { handler, ok, HttpError } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { findOffer } from '@/lib/offers/catalog';
import { getAppSessionForAccount, publicAppSession } from '@/lib/apps';
import { one } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Looks up one tracked install session by its bearer token. */
export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handler(async () => {
    const account = await requireAccount();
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

    return ok({
      session: publicAppSession(session),
      verifySeconds,
      // Server-issued remaining time keeps the client countdown immune to any
      // clock difference between the browser and the database.
      remainingSeconds: session.clicked_at ? Math.max(0, Math.ceil(verifySeconds - elapsed)) : null,
    });
  });
}
