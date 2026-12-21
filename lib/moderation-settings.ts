import { one, query } from './db';
import { DEFAULT_MODERATION_SETTINGS, normalizeModerationSettings, type ModerationSettings } from './moderation-defaults';

export {
  canReviewOffers,
  DEFAULT_MODERATION_SETTINGS,
  normalizeModerationSettings,
  offerNeedsReview,
  statusForAction,
  type AutoRestrictionAction,
  type BotAction,
  type ModerationBotState,
  type ModerationBotSummary,
  type ModerationSettings,
  type OfferHoldMode,
  type ReviewMinRole,
} from './moderation-defaults';

/**
 * Owner/admin controlled moderation rules. Stored in provider_state so every
 * serverless instance reads the same values and no migration is needed.
 */
const KEY = 'moderation';
const MOD_KEY = 'moderation_rules';

async function readStored(): Promise<Partial<Record<keyof ModerationSettings, unknown>>> {
  const row = await one<{ value: Record<string, unknown> | null }>(
    `select value from provider_state where key = $1`,
    [KEY],
  ).catch(() => null);
  if (row?.value && typeof row.value === 'object') return row.value;
  // Older deployments stored the rules under a second key; read it as a fallback.
  const legacy = await one<{ value: Record<string, unknown> | null }>(
    `select value from provider_state where key = $1`,
    [MOD_KEY],
  ).catch(() => null);
  return legacy?.value && typeof legacy.value === 'object' ? legacy.value : {};
}

export async function getModerationSettings(): Promise<ModerationSettings> {
  return normalizeModerationSettings(await readStored());
}

export async function updateModerationSettings(patch: Partial<ModerationSettings>): Promise<ModerationSettings> {
  const current = await getModerationSettings();
  const next = normalizeModerationSettings({ ...current, ...patch });
  await query(
    `insert into provider_state (key, value, updated_at)
     values ($1, $2::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [KEY, JSON.stringify(next)],
  );
  return next;
}

/** Keep the default exported from the pure module reachable here too. */
export { DEFAULT_MODERATION_SETTINGS as DEFAULT_MODERATION };
