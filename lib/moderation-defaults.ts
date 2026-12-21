/**
 * Client-safe moderation types, defaults and pure rule helpers.
 * Kept free of database imports so admin UI components can use the same rules
 * and defaults as the server.
 */
export type OfferHoldMode = 'off' | 'high_value';
export type AutoRestrictionAction = 'timeout' | 'freeze' | 'suspend' | 'ban';
export type ReviewMinRole = 'mod' | 'admin' | 'owner';

export type ModerationSettings = {
  /** Optional site-wide hold policy. Default off; risky users are held per-account. */
  holdMode: OfferHoldMode;
  /** Minimum payout in cents that is held when holdMode is 'high_value'. */
  holdMinCents: number;
  /** Accounts at or above this risk score have their offer completions held. 0 turns it off. */
  holdRiskScore: number;
  /** Lowest role that may approve or reject a held offer. */
  reviewMinRole: ReviewMinRole;
  /** Master switch for automatic holds/restrictions from offer fraud signals. */
  autoModerationEnabled: boolean;
  /** Apply a restriction when one IP completes offers for too many accounts. */
  autoHoldSharedNetwork: boolean;
  /** Number of shared-network flags in 24h that triggers the automatic action. */
  sharedNetworkFlagLimit: number;
  /** Action applied when the flag limit is reached. */
  autoAction: AutoRestrictionAction;
  /** Duration in hours for autoAction; 0 = permanent (not allowed for timeout). */
  autoActionHours: number;
  /** Risk score that triggers an automatic action; 0 turns this rule off. */
  autoRiskScore: number;
  autoRiskAction: AutoRestrictionAction;
  autoRiskActionHours: number;
  /** Default durations (hours) used when staff do not pick one. 0 = permanent. */
  defaultBanHours: number;
  defaultFreezeHours: number;
  defaultSuspendHours: number;
  /** Default timeout length in minutes. */
  defaultTimeoutMinutes: number;
  /** Reason text used for automatic actions and as the suggested default. */
  autoActionReason: string;
  defaultBanReason: string;
  defaultFreezeReason: string;
  defaultSuspendReason: string;
  defaultTimeoutReason: string;
};

export const DEFAULT_MODERATION_SETTINGS: ModerationSettings = {
  // Normal users are credited instantly. Only accounts whose risk score reaches
  // the per-user threshold below have completions held for review; owners can
  // optionally hold high-value offers too, but never everyone by default.
  holdMode: 'off',
  holdMinCents: 300,
  holdRiskScore: 20,
  reviewMinRole: 'mod',
  autoModerationEnabled: true,
  autoHoldSharedNetwork: true,
  sharedNetworkFlagLimit: 3,
  autoAction: 'freeze',
  autoActionHours: 24,
  autoRiskScore: 0,
  autoRiskAction: 'freeze',
  autoRiskActionHours: 24,
  defaultBanHours: 0,
  defaultFreezeHours: 0,
  defaultSuspendHours: 0,
  defaultTimeoutMinutes: 60,
  autoActionReason: 'Automatic moderation: repeated shared-network offer flags',
  defaultBanReason: 'Offer policy violation',
  defaultFreezeReason: 'Manual review in progress',
  defaultSuspendReason: 'Account suspended for review',
  defaultTimeoutReason: 'Short earning pause',
};

const HOLD_MODES: OfferHoldMode[] = ['off', 'high_value'];
const AUTO_ACTIONS: AutoRestrictionAction[] = ['timeout', 'freeze', 'suspend', 'ban'];
const REVIEW_ROLES: ReviewMinRole[] = ['mod', 'admin', 'owner'];

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.trunc(num)));
}

function cleanText(value: unknown, fallback: string, max = 200): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : fallback;
}

function pick<T extends string>(value: unknown, allowed: T[], fallback: T): T {
  return typeof value === 'string' && (allowed as string[]).includes(value) ? (value as T) : fallback;
}

export function normalizeModerationSettings(input: Partial<Record<keyof ModerationSettings, unknown>>): ModerationSettings {
  const d = DEFAULT_MODERATION_SETTINGS;
  return {
    // Legacy 'all' (the old global-hold default) is intentionally migrated to
    // 'off': holds are per-account risk based, never site-wide by default.
    holdMode: pick(input.holdMode, HOLD_MODES, d.holdMode),
    holdMinCents: clampInt(input.holdMinCents, 0, 10_000_000, d.holdMinCents),
    holdRiskScore: clampInt(input.holdRiskScore, 0, 10_000, d.holdRiskScore),
    reviewMinRole: pick(input.reviewMinRole, REVIEW_ROLES, d.reviewMinRole),
    autoModerationEnabled: typeof input.autoModerationEnabled === 'boolean' ? input.autoModerationEnabled : d.autoModerationEnabled,
    autoHoldSharedNetwork: typeof input.autoHoldSharedNetwork === 'boolean' ? input.autoHoldSharedNetwork : d.autoHoldSharedNetwork,
    sharedNetworkFlagLimit: clampInt(input.sharedNetworkFlagLimit, 1, 50, d.sharedNetworkFlagLimit),
    autoAction: pick(input.autoAction, AUTO_ACTIONS, d.autoAction),
    autoActionHours: clampInt(input.autoActionHours, 0, 24 * 365, d.autoActionHours),
    autoRiskScore: clampInt(input.autoRiskScore, 0, 10_000, d.autoRiskScore),
    autoRiskAction: pick(input.autoRiskAction, AUTO_ACTIONS, d.autoRiskAction),
    autoRiskActionHours: clampInt(input.autoRiskActionHours, 0, 24 * 365, d.autoRiskActionHours),
    defaultBanHours: clampInt(input.defaultBanHours, 0, 24 * 365, d.defaultBanHours),
    defaultFreezeHours: clampInt(input.defaultFreezeHours, 0, 24 * 365, d.defaultFreezeHours),
    defaultSuspendHours: clampInt(input.defaultSuspendHours, 0, 24 * 365, d.defaultSuspendHours),
    defaultTimeoutMinutes: clampInt(input.defaultTimeoutMinutes, 1, 60 * 24 * 30, d.defaultTimeoutMinutes),
    autoActionReason: cleanText(input.autoActionReason, d.autoActionReason, 300),
    defaultBanReason: cleanText(input.defaultBanReason, d.defaultBanReason, 300),
    defaultFreezeReason: cleanText(input.defaultFreezeReason, d.defaultFreezeReason, 300),
    defaultSuspendReason: cleanText(input.defaultSuspendReason, d.defaultSuspendReason, 300),
    defaultTimeoutReason: cleanText(input.defaultTimeoutReason, d.defaultTimeoutReason, 300),
  };
}

/**
 * Does this offer completion need staff approval before it credits?
 * Holds are per-account: a risky account's offers are held, while normal
 * accounts are credited instantly. Staff accounts are never held.
 */
export function offerNeedsReview(
  settings: ModerationSettings,
  payoutCents: number,
  account?: { riskScore?: number | null; role?: string | null },
): boolean {
  const role = (account?.role ?? 'user').toLowerCase();
  if (role === 'owner' || role === 'admin' || role === 'mod') return false;
  const riskScore = Math.max(0, Number(account?.riskScore ?? 0));
  if (settings.holdRiskScore > 0 && riskScore >= settings.holdRiskScore) return true;
  if (settings.holdMode === 'high_value') return payoutCents >= settings.holdMinCents;
  return false;
}

const ROLE_RANK: Record<string, number> = { user: 0, mod: 1, admin: 2, owner: 3 };

export function canReviewOffers(role: string | null | undefined, settings: ModerationSettings): boolean {
  return (ROLE_RANK[role ?? 'user'] ?? 0) >= (ROLE_RANK[settings.reviewMinRole] ?? 1);
}

/** Maps an automatic action to the account status it sets. */
export function statusForAction(action: AutoRestrictionAction): 'timeout' | 'frozen' | 'suspended' | 'banned' {
  switch (action) {
    case 'ban':
      return 'banned';
    case 'suspend':
      return 'suspended';
    case 'timeout':
      return 'timeout';
    default:
      return 'frozen';
  }
}
