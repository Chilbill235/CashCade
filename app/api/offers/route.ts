import { handler, ok } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { OFFERS } from '@/lib/offers/catalog';
import { getOfferProgress } from '@/lib/offers/service';
import { query } from '@/lib/db';
import { videoMaxPayoutCents, videoMinPayoutCents } from '@/lib/video';

export const dynamic = 'force-dynamic';

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();
    const [progress, savedRows] = await Promise.all([
      getOfferProgress(account.id),
      query<{ offer_id: string }>(`select offer_id from saved_offers where account_id = $1`, [account.id]),
    ]);
    const byOffer = new Map(progress.map((row) => [row.offerId, row]));
    const saved = new Set(savedRows.map((row) => row.offer_id));

    return ok({
      offers: OFFERS.map((offer) => {
        const record = byOffer.get(offer.slug) ?? null;
        const completedToday = Boolean(record?.completedToday);
        // Video offers pick a random clip length, so the card shows the real
        // range instead of a single number the user may never be paid.
        const variablePayout = offer.kind === 'video';
        const minPayoutCents = variablePayout ? videoMinPayoutCents(offer) : offer.payoutCents;
        const maxPayoutCents = variablePayout ? videoMaxPayoutCents(offer) : offer.payoutCents;
        const watchLabel = variablePayout
          ? offer.videoQuiz?.length
            ? `${offer.videoSeconds ?? 60}s film · ${offer.videoQuiz.length} questions`
            : '90–180s watch'
          : undefined;
        return {
          slug: offer.slug,
          title: offer.title,
          brand: offer.brand,
          glyph: offer.glyph,
          accent: offer.accent,
          category: offer.category,
          payoutCents: offer.payoutCents,
          minPayoutCents,
          maxPayoutCents,
          variablePayout,
          watchLabel,
          minutes: offer.minutes,
          difficulty: offer.difficulty,
          tagline: offer.tagline,
          platform: offer.platform,
          premium: Boolean(offer.premium),
          hot: Boolean(offer.hot),
          repeatable: offer.repeatable ?? null,
          status: record?.status ?? 'available',
          completedAt: record?.completedAt ?? null,
          locked: Boolean(offer.repeatable === 'daily' && completedToday),
          completed: record?.status === 'completed' && !offer.repeatable,
          pendingReview: record?.status === 'pending_review',
          saved: saved.has(offer.slug),
          requiresQualify: Boolean(offer.qualify?.length),
        };
      }),
    });
  });
}
