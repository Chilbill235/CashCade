import { one, query } from './db';

/**
 * Site-wide switches the owner controls from the console. They live in the
 * existing `provider_state` key/value table so they survive serverless
 * instances and need no migration of their own.
 */
const ADS_KEY = 'ads';

export type AdsSettings = {
  /** Master switch for sponsored breaks and ad blocks. */
  enabled: boolean;
  /**
   * Estimated money one ad impression earns, in cents. Monetag does not expose
   * revenue to the app, so this is the owner's figure from their dashboard and
   * only ever used to show a net number. Defaults from `AD_REVENUE_PER_BREAK_CENTS`.
   */
  revenuePerBreakCents: number;
  /** Runtime Monetag settings (fall back to NEXT_PUBLIC_MONETAG_* env vars). */
  monetagZoneId: string;
  monetagSdkUrl: string;
  monetagClickUrl: string;
};

function defaultRevenuePerBreakCents(): number {
  const value = Math.round(Number(process.env.AD_REVENUE_PER_BREAK_CENTS));
  return Number.isFinite(value) && value >= 0 && value <= 10_000 ? value : 1;
}

function cleanUrl(value: string | undefined): string {
  const raw = (value ?? '').trim();
  if (!raw) return '';
  try {
    const url = new URL(raw);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : '';
  } catch {
    return '';
  }
}

function cleanZone(value: string | undefined): string {
  return (value ?? '').trim().replace(/[^a-zA-Z0-9_]/g, '').slice(0, 64);
}

type StoredAds = Partial<AdsSettings>;

function defaults(): AdsSettings {
  return {
    enabled: true,
    revenuePerBreakCents: defaultRevenuePerBreakCents(),
    monetagZoneId: cleanZone(process.env.NEXT_PUBLIC_MONETAG_ZONE_ID),
    monetagSdkUrl: cleanUrl(process.env.NEXT_PUBLIC_MONETAG_SDK_URL),
    monetagClickUrl: cleanUrl(process.env.NEXT_PUBLIC_MONETAG_CLICK_URL),
  };
}

async function readStored(): Promise<StoredAds> {
  const row = await one<{ value: StoredAds | null }>(
    `select value from provider_state where key = $1`,
    [ADS_KEY],
  ).catch(() => null);
  return row?.value ?? {};
}

export async function getAdsSettings(): Promise<AdsSettings> {
  const stored = await readStored();
  const base = defaults();
  return {
    enabled: stored.enabled !== false,
    revenuePerBreakCents:
      typeof stored.revenuePerBreakCents === 'number' && stored.revenuePerBreakCents >= 0
        ? stored.revenuePerBreakCents
        : base.revenuePerBreakCents,
    monetagZoneId:
      typeof stored.monetagZoneId === 'string' ? cleanZone(stored.monetagZoneId) : base.monetagZoneId,
    monetagSdkUrl:
      typeof stored.monetagSdkUrl === 'string' ? cleanUrl(stored.monetagSdkUrl) : base.monetagSdkUrl,
    monetagClickUrl:
      typeof stored.monetagClickUrl === 'string' ? cleanUrl(stored.monetagClickUrl) : base.monetagClickUrl,
  };
}

/** Sponsored breaks are on unless the owner has explicitly paused them. */
export async function getAdsEnabled(): Promise<boolean> {
  return (await getAdsSettings()).enabled;
}

export async function updateAdsSettings(patch: Partial<AdsSettings>): Promise<AdsSettings> {
  const current = await getAdsSettings();
  const next: AdsSettings = {
    enabled: patch.enabled ?? current.enabled,
    revenuePerBreakCents: patch.revenuePerBreakCents ?? current.revenuePerBreakCents,
    monetagZoneId:
      patch.monetagZoneId !== undefined ? cleanZone(patch.monetagZoneId) : current.monetagZoneId,
    monetagSdkUrl:
      patch.monetagSdkUrl !== undefined ? cleanUrl(patch.monetagSdkUrl) : current.monetagSdkUrl,
    monetagClickUrl:
      patch.monetagClickUrl !== undefined ? cleanUrl(patch.monetagClickUrl) : current.monetagClickUrl,
  };
  await query(
    `insert into provider_state (key, value, updated_at)
     values ($1, $2::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [ADS_KEY, JSON.stringify(next)],
  );
  return next;
}

export async function setAdsEnabled(enabled: boolean): Promise<void> {
  await updateAdsSettings({ enabled });
}
