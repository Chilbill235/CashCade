import { handler, ok } from '@/lib/api';
import { requireAccount } from '@/lib/auth';
import { query } from '@/lib/db';
import { signPayload } from '@/lib/crypto';
import { assertAccountActive } from '@/lib/account-status';
import { appBaseUrl, listPwaDevices, returnVerificationEnabled, verificationSources } from '@/lib/apps';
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
    // This route mints the campaigns' signed tracking links, so it is a creator
    // endpoint: blocked accounts get the account-state JSON, not new links.
    assertAccountActive(account);

    const [pwa, progress, eventRows, campaignEvents] = await Promise.all([
      listPwaDevices(account.id),
      getOfferProgress(account.id),
      query<any>(
        `select id::float8 as id, campaign, platform, event, level, version, source, created_at
           from app_events where account_id = $1
           order by created_at desc limit 20`,
        [account.id],
      ),
      // One row per campaign + event, not capped: this drives the live checklist.
      // Only signed reports count, so the checklist matches the payout gate.
      query<{ campaign: string; event: string; level: number | null; source: string; at: string }>(
        `select campaign, event, max(coalesce(level, 0))::int as level,
                max(source) as source, max(created_at) as at
           from app_events
          where account_id = $1 and source = any($2::text[])
          group by campaign, event`,
        [account.id, verificationSources()],
      ),
    ]);

    const trackedOffers = OFFERS.filter(
      (offer) => offer.kind === 'app_store' || offer.kind === 'video' || offer.kind === 'game',
    ).map(
      (offer) => {
        const required =
          offer.kind === 'app_store' || offer.kind === 'game'
            ? offer.requiredEvents?.length
              ? offer.requiredEvents
              : offer.kind === 'game'
                ? ['install', 'open', 'level_complete']
                : ['install']
            : [];
        const reported = campaignEvents.filter((row) => row.campaign === offer.slug);
        const seen = new Set(reported.map((row) => row.event));
        return {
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
          requiredEvents: required,
          events: reported.map((row) => ({
            event: row.event,
            level: Number(row.level ?? 0) || null,
            at: new Date(row.at).toISOString(),
          })),
          missingEvents: required.filter((event) => !seen.has(event)),
          progress: progress.find((row) => row.offerId === offer.slug) ?? null,
        };
      },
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
        source: row.source ?? 'client',
        createdAt: new Date(row.created_at).toISOString(),
      })),
      tracking: {
        postbackConfigured: Boolean(process.env.APP_POSTBACK_SECRET),
        sdkConfigured: Boolean(process.env.APP_SDK_SECRET || process.env.APP_POSTBACK_SECRET),
        // Tracked return visits verify installs when no partner report arrives.
        returnVerification: returnVerificationEnabled(),
      },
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
