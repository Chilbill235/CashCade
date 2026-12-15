import { signPayload } from './crypto';
import { query } from './db';

export type DeveloperCampaign = {
  campaign: string;
  platform: 'android' | 'ios' | 'desktop';
  label: string;
};

export const DEVELOPER_CAMPAIGNS: DeveloperCampaign[] = [
  { campaign: 'app-android', platform: 'android', label: 'Android APK' },
  { campaign: 'app-ios', platform: 'ios', label: 'iOS TestFlight' },
  { campaign: 'app-desktop', platform: 'desktop', label: 'Desktop build' },
];

export function platformForCampaign(campaign: string): 'android' | 'ios' | 'desktop' | 'web' {
  const known = DEVELOPER_CAMPAIGNS.find((item) => item.campaign === campaign);
  if (known) return known.platform;
  if (/android|apk/i.test(campaign)) return 'android';
  if (/ios|iphone|ipad|testflight/i.test(campaign)) return 'ios';
  if (/desktop|windows|mac|linux/i.test(campaign)) return 'desktop';
  return 'web';
}

export function platformLabel(platform: string): string {
  if (platform === 'ios') return 'iOS';
  if (platform === 'android') return 'Android';
  if (platform === 'desktop') return 'Desktop';
  return 'Web';
}

/**
 * Public base URL for links generated inside a request. Prefer the request's
 * own host so preview deployments and custom domains never emit localhost
 * links; fall back to configured/Vercel URLs when no host is available.
 */
export function requestBaseUrl(req: Request): string {
  const headers = req.headers;
  const forwardedHost = headers.get('x-forwarded-host')?.split(',')[0]?.trim();
  const host = forwardedHost || headers.get('host')?.split(',')[0]?.trim() || '';
  const isLocalHost = !host || /^(localhost|127\.|0\.0\.0\.0|\[::1\])(?::|$)/i.test(host);
  const forwardedProto = headers.get('x-forwarded-proto')?.split(',')[0]?.trim();
  const proto = forwardedProto || (isLocalHost ? 'http' : 'https');
  if (host && !isLocalHost) return `${proto}://${host}`;

  const configured = process.env.APP_URL?.replace(/\/$/, '');
  if (configured && !/^https?:\/\/(localhost|127\.|0\.0\.0\.0|\[::1\])/i.test(configured)) return configured;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.replace(/^https?:\/\//, '').replace(/\/$/, '')}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/^https?:\/\//, '').replace(/\/$/, '')}`;
  }
  return configured || (host ? `${proto}://${host}` : 'http://localhost:3000');
}

export type DeveloperLinkStats = {
  clicks: number;
  opens: number;
  installs: number;
  levels: number;
  events: number;
  lastEventAt: string | null;
  lastClickAt: string | null;
};

export type DeveloperLink = DeveloperCampaign & {
  url: string;
  openPixel: string;
  eventsUrl: string;
  token: string;
  expiresAt: string;
  stats: DeveloperLinkStats;
};

const TRACK_TOKEN_TTL_SECONDS = 60 * 60 * 24 * 90;

export function signTrackingToken(accountId: string, campaign: string, referralCode: string): string {
  return signPayload({ a: accountId, c: campaign, t: referralCode }, TRACK_TOKEN_TTL_SECONDS);
}

/**
 * Builds the signed native-build links for an account plus live click/event
 * counts for each campaign. Every URL is anchored to `base` (the current
 * request host), so the links work immediately in any deployment.
 */
export async function getDeveloperLinks(
  account: { id: string; referral_code: string },
  base: string,
): Promise<DeveloperLink[]> {
  const cleanBase = base.replace(/\/$/, '');
  const codes = DEVELOPER_CAMPAIGNS.map((item) => item.campaign);
  const [eventRows, clickRows] = await Promise.all([
    query<{ campaign: string; opens: number; installs: number; levels: number; events: number; last_at: string | null }>(
      `select campaign,
              count(*) filter (where event = 'open')::int as opens,
              count(*) filter (where event = 'install')::int as installs,
              count(*) filter (where event = 'level_complete')::int as levels,
              count(*)::int as events,
              max(created_at) as last_at
         from app_events
        where account_id = $1 and campaign = any($2::text[])
        group by campaign`,
      [account.id, codes],
    ).catch(() => []),
    query<{ code: string; clicks: number; last_at: string | null }>(
      `select code, count(*)::int as clicks, max(created_at) as last_at
         from link_clicks
        where account_id = $1 and code = any($2::text[])
        group by code`,
      [account.id, codes],
    ).catch(() => []),
  ]);

  const eventsByCampaign = new Map(eventRows.map((row) => [row.campaign, row]));
  const clicksByCampaign = new Map(clickRows.map((row) => [row.code, row]));

  return DEVELOPER_CAMPAIGNS.map((campaign) => {
    const token = signTrackingToken(account.id, campaign.campaign, account.referral_code);
    const payload = token.split('.')[0];
    let expiresAt = new Date(Date.now() + TRACK_TOKEN_TTL_SECONDS * 1000).toISOString();
    try {
      const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { exp?: number };
      if (typeof decoded.exp === 'number') expiresAt = new Date(decoded.exp * 1000).toISOString();
    } catch {
      /* keep fallback expiry */
    }
    const event = eventsByCampaign.get(campaign.campaign);
    const clicks = clicksByCampaign.get(campaign.campaign);
    return {
      ...campaign,
      url: `${cleanBase}/l/${campaign.campaign}?u=${encodeURIComponent(account.referral_code)}&utm_source=dashboard&utm_medium=partner&utm_campaign=${encodeURIComponent(campaign.campaign)}`,
      openPixel: `${cleanBase}/api/track/open?token=${token}`,
      eventsUrl: `${cleanBase}/api/track/app`,
      token,
      expiresAt,
      stats: {
        clicks: Number(clicks?.clicks ?? 0),
        opens: Number(event?.opens ?? 0),
        installs: Number(event?.installs ?? 0),
        levels: Number(event?.levels ?? 0),
        events: Number(event?.events ?? 0),
        lastEventAt: event?.last_at ? new Date(event.last_at).toISOString() : null,
        lastClickAt: clicks?.last_at ? new Date(clicks.last_at).toISOString() : null,
      },
    };
  });
}
