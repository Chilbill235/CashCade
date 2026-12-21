/**
 * Client-safe moderation types, defaults and pure rule helpers.
 * Kept free of database imports so admin UI components can use the same rules
 * and defaults as the server.
 */
export type OfferHoldMode = 'off' | 'high_value';
export type AutoRestrictionAction = 'timeout' | 'freeze' | 'suspend' | 'ban';
export type ReviewMinRole = 'mod' | 'admin' | 'owner';
export type BotAction = 'hold_offers' | 'timeout' | 'freeze' | 'suspend' | 'ban';

export type ModerationBotState = {
  /** -1 = softer than defaults, +1 = harsher. Adjusts warning thresholds. */
  bias: number;
  /** How many staff outcomes the bot has learned from. */
  outcomes: number;
  adjustments: number;
  lastAction: string | null;
  lastAccountId: string | null;
  lastUsername: string | null;
  lastReason: string | null;
  lastAt: string | null;
  updatedAt: string | null;
};

export type ModerationBotRecent = {
  id: number;
  action: string;
  reason: string;
  username: string;
  createdAt: string | null;
};

export type ModerationBotSummary = ModerationBotState & {
  recent: ModerationBotRecent[];
  thresholds: { hold: number; timeout: number; freeze: number; suspend: number; ban: number } | null;
};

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
  /** Auto moderation bot: escalates accounts as they collect more warnings. */
  autoBotEnabled: boolean;
  botHoldAtWarnings: number;
  botTimeoutAtWarnings: number;
  botFreezeAtWarnings: number;
  botSuspendAtWarnings: number;
  botBanAtWarnings: number;
  botTimeoutMinutes: number;
  botFreezeHours: number;
  botSuspendHours: number;
  botBanHours: number;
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
  autoBotEnabled: true,
  botHoldAtWarnings: 1,
  botTimeoutAtWarnings: 2,
  botFreezeAtWarnings: 3,
  botSuspendAtWarnings: 4,
  botBanAtWarnings: 5,
  botTimeoutMinutes: 60,
  botFreezeHours: 24,
  botSuspendHours: 72,
  botBanHours: 0,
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
    autoBotEnabled: typeof input.autoBotEnabled === 'boolean' ? input.autoBotEnabled : d.autoBotEnabled,
    botHoldAtWarnings: clampInt(input.botHoldAtWarnings, 1, 100, d.botHoldAtWarnings),
    botTimeoutAtWarnings: clampInt(input.botTimeoutAtWarnings, 1, 100, d.botTimeoutAtWarnings),
    botFreezeAtWarnings: clampInt(input.botFreezeAtWarnings, 1, 100, d.botFreezeAtWarnings),
    botSuspendAtWarnings: clampInt(input.botSuspendAtWarnings, 1, 100, d.botSuspendAtWarnings),
    botBanAtWarnings: clampInt(input.botBanAtWarnings, 1, 100, d.botBanAtWarnings),
    botTimeoutMinutes: clampInt(input.botTimeoutMinutes, 1, 43_200, d.botTimeoutMinutes),
    botFreezeHours: clampInt(input.botFreezeHours, 0, 24 * 365, d.botFreezeHours),
    botSuspendHours: clampInt(input.botSuspendHours, 0, 24 * 365, d.botSuspendHours),
    botBanHours: clampInt(input.botBanHours, 0, 24 * 365, d.botBanHours),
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
  account?: { riskScore?: number | null; role?: string | null; holdOffers?: boolean | null },
): boolean {
  const role = (account?.role ?? 'user').toLowerCase();
  if (role === 'owner' || role === 'admin' || role === 'mod') return false;
  // Explicit per-user hold set by staff in the user inspector.
  if (account?.holdOffers === true) return true;
  const riskScore = Math.max(0, Number(account?.riskScore ?? 0));
  if (settings.holdRiskScore > 0 && riskScore >= settings.holdRiskScore) return true;
  if (settings.holdMode === 'high_value') return payoutCents >= settings.holdMinCents;
  return false;
}

export const DEFAULT_BOT_STATE: ModerationBotState = {
  bias: 0,
  outcomes: 0,
  adjustments: 0,
  lastAction: null,
  lastAccountId: null,
  lastUsername: null,
  lastReason: null,
  lastAt: null,
  updatedAt: null,
};

/** Thresholds shifted by the learned bias. Higher bias acts earlier, lower acts later. */
export function botWarningThresholds(settings: ModerationSettings, bias: number) {
  const shift = Math.round(Math.max(-1, Math.min(1, bias || 0)) * 1.5);
  const adjust = (value: number) => Math.max(1, value - shift);
  const hold = adjust(settings.botHoldAtWarnings);
  const timeout = Math.max(hold, adjust(settings.botTimeoutAtWarnings));
  const freeze = Math.max(timeout, adjust(settings.botFreezeAtWarnings));
  const suspend = Math.max(freeze, adjust(settings.botSuspendAtWarnings));
  const ban = Math.max(suspend, adjust(settings.botBanAtWarnings));
  return { hold, timeout, freeze, suspend, ban };
}

/** Picks the strongest bot action for the account's warning count, or null. */
export function botActionForWarnings(
  settings: ModerationSettings,
  warnings: number,
  bias = 0,
): { action: BotAction; reason: string } | null {
  if (!settings.autoBotEnabled) return null;
  const count = Math.max(0, Math.trunc(Number(warnings) || 0));
  const t = botWarningThresholds(settings, bias);
  if (count >= t.ban) {
    return { action: 'ban', reason: `Auto-mod bot: ${count} warnings reached the ban threshold (${t.ban}).` };
  }
  if (count >= t.suspend) {
    return { action: 'suspend', reason: `Auto-mod bot: ${count} warnings reached the suspend threshold (${t.suspend}).` };
  }
  if (count >= t.freeze) {
    return { action: 'freeze', reason: `Auto-mod bot: ${count} warnings reached the freeze threshold (${t.freeze}).` };
  }
  if (count >= t.timeout) {
    return { action: 'timeout', reason: `Auto-mod bot: ${count} warnings reached the timeout threshold (${t.timeout}).` };
  }
  if (count >= t.hold) {
    return { action: 'hold_offers', reason: `Auto-mod bot: ${count} warning${count === 1 ? '' : 's'} — offers are held for review.` };
  }
  return null;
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
