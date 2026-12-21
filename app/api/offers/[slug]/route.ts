import { handler, ok, HttpError } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { findOffer, publicOffer } from '@/lib/offers/catalog';
import { getOfferProgress, getOfferQualificationState } from '@/lib/offers/service';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }) {
  return handler(async () => {
    const account = await requireAccount();
    const { slug } = await params;
    const offer = findOffer(slug);
    if (!offer) throw new HttpError(404, 'Offer not found.', 'offer_not_found');
    const progress = (await getOfferProgress(account.id)).find((row) => row.offerId === slug) ?? null;
    const qualification = await getOfferQualificationState(account.id, slug);
    return ok({ offer: publicOffer(offer), progress, qualification });
  });
}
