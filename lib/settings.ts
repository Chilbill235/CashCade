import { one, query } from './db';

/**
 * Site-wide switches the owner controls from the console. They live in the
 * existing `provider_state` key/value table so they survive serverless
 * instances and need no migration of their own.
 */
const ADS_KEY = 'ads';

export type AdsSettings = {
  /** Master switch for sponsored breaks. */
  enabled: boolean;
  /**
   * Estimated money one ad impression earns, in cents. Monetag does not expose
   * revenue to the app, so this is the owner's figure from their dashboard and
   * only ever used to show a net number. Defaults from `AD_REVENUE_PER_BREAK_CENTS`.
   */
  revenuePerBreakCents: number;
};

function defaultRevenuePerBreakCents(): number {
  const value = Math.round(Number(process.env.AD_REVENUE_PER_BREAK_CENTS));
  return Number.isFinite(value) && value >= 0 && value <= 10_000 ? value : 1;
}

type StoredAds = { enabled?: boolean; revenuePerBreakCents?: number };

async function readStored(): Promise<StoredAds> {
  const row = await one<{ value: StoredAds | null }>(
    `select value from provider_state where key = $1`,
    [ADS_KEY],
  ).catch(() => null);
  return row?.value ?? {};
}

export async function getAdsSettings(): Promise<AdsSettings> {
  const stored = await readStored();
  return {
    enabled: stored.enabled !== false,
    revenuePerBreakCents:
      typeof stored.revenuePerBreakCents === 'number' && stored.revenuePerBreakCents >= 0
        ? stored.revenuePerBreakCents
        : defaultRevenuePerBreakCents(),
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
