import { handler, ok } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { signPayload } from '@/lib/crypto';
import { appBaseUrl, listPwaDevices } from '@/lib/apps';
import { getOfferProgress } from '@/lib/offers/service';
import { OFFERS } from '@/lib/offers/catalog';

export const dynamic = 'force-dynamic';

const CAMPAIGNS = [
  { campaign: 'app-android', platform: 'android', label: 'Android APK' },
  { campaign: 'app-ios', platform: 'ios', label: 'iOS TestFlight' },
  { campaign: 'app-desktop', platform: 'desktop', label: 'Desktop build' },
];

export async function GET() {
  return handler(async () => {
    const account = await requireAccount();

    const [pwa, progress, eventRows] = await Promise.all([
      listPwaDevices(account.id),
      getOfferProgress(account.id),
      query<any>(
        `select id::float8 as id, campaign, platform, event, level, version, created_at
           from app_events where account_id = $1
           order by created_at desc limit 20`,
        [account.id],
      ),
    ]);

    const trackedOffers = OFFERS.filter((offer) => offer.kind === 'app_store' || offer.kind === 'video').map(
      (offer) => ({
        slug: offer.slug,
        title: offer.title,
        brand: offer.brand,
        glyph: offer.glyph,
        accent: offer.accent,
        category: offer.category,
        payoutCents: offer.payoutCents,
        minutes: offer.minutes,
        difficulty: offer.difficulty,
        tagline: offer.tagline,
        platform: offer.platform,
        kind: offer.kind,
        storeName: offer.storeName ?? null,
        storeUrl: offer.storeUrl ?? null,
        verifySeconds: offer.verifySeconds ?? null,
        videoSeconds: offer.videoSeconds ?? null,
        repeatable: offer.repeatable ?? null,
        progress: progress.find((row) => row.offerId === offer.slug) ?? null,
      }),
    );

    return ok({
      pwa,
      offers: trackedOffers,
      events: eventRows.map((row) => ({
        id: Number(row.id),
        campaign: row.campaign,
        platform: row.platform,
        event: row.event,
        level: row.level ?? null,
        version: row.version ?? null,
        createdAt: new Date(row.created_at).toISOString(),
      })),
      links: CAMPAIGNS.map((campaign) => {
        const token = signPayload(
          { a: account.id, c: campaign.campaign, t: account.referral_code },
          60 * 60 * 24 * 90,
        );
        return {
          ...campaign,
          url: `${appBaseUrl()}/r/${campaign.campaign}?u=${account.referral_code}`,
          openPixel: `${appBaseUrl()}/api/track/open?token=${token}`,
          token,
        };
      }),
    });
  });
}
