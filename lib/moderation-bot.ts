import { missingColumns, one, query } from './db';
import { deleteSessions, logAudit } from './auth';
import { notify } from './notify';
import { publish } from './realtime';
import { raiseOwnerAlert } from './alerts';
import { getModerationSettings } from './moderation-settings';
import {
  DEFAULT_BOT_STATE,
  botActionForWarnings,
  type BotAction,
  type ModerationBotState,
  type ModerationBotSummary,
} from './moderation-defaults';

const BOT_KEY = 'moderation_bot';

let schemaReady: Promise<void> | null = null;

/**
 * Adds the per-user moderation columns in place so an old database does not
 * crash when the inspector or offer service reads them.
 */
export function ensureModerationSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      const columns: Array<[string, string]> = [
        ['hold_offers', 'hold_offers boolean not null default false'],
        ['warning_count', 'warning_count integer not null default 0'],
        ['last_warning_at', 'last_warning_at timestamptz'],
      ];
      const missing = await missingColumns('accounts', columns.map(([name]) => name));
      if (!missing.length) return;
      const clauses = columns
        .filter(([name]) => missing.includes(name))
        .map(([, ddl]) => `add column if not exists ${ddl}`)
        .join(', ');
      await query(`alter table accounts ${clauses}`);
    })().catch((error) => {
      schemaReady = null;
      console.warn('[moderation] schema heal failed', error?.message ?? error);
    });
  }
  return schemaReady ?? Promise.resolve();
}

function normalizeBotState(value: unknown): ModerationBotState {
  const raw = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const biasRaw = Number(raw.bias ?? 0);
  const bias = Number.isFinite(biasRaw) ? Math.max(-1, Math.min(1, biasRaw)) : 0;
  return {
    bias: Math.round(bias * 1000) / 1000,
    outcomes: Math.max(0, Math.trunc(Number(raw.outcomes ?? 0) || 0)),
    adjustments: Math.max(0, Math.trunc(Number(raw.adjustments ?? 0) || 0)),
    lastAction: typeof raw.lastAction === 'string' ? raw.lastAction : null,
    lastAccountId: typeof raw.lastAccountId === 'string' ? raw.lastAccountId : null,
    lastUsername: typeof raw.lastUsername === 'string' ? raw.lastUsername : null,
    lastReason: typeof raw.lastReason === 'string' ? raw.lastReason : null,
    lastAt: typeof raw.lastAt === 'string' ? raw.lastAt : null,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  };
}

export async function getBotState(): Promise<ModerationBotState> {
  const row = await one<{ value: unknown }>(
    `select value from provider_state where key = $1`,
    [BOT_KEY],
  ).catch(() => null);
  return row?.value ? normalizeBotState(row.value) : { ...DEFAULT_BOT_STATE };
}

async function saveBotState(next: ModerationBotState): Promise<ModerationBotState> {
  const state = normalizeBotState({ ...next, updatedAt: new Date().toISOString() });
  await query(
    `insert into provider_state (key, value, updated_at)
     values ($1, $2::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [BOT_KEY, JSON.stringify(state)],
  ).catch((error) => {
    console.warn('[moderation-bot] could not persist state', error?.message ?? error);
  });
  return state;
}

/**
 * Staff feedback teaches the bot. "harsher" lowers warning thresholds a little,
 * "softer" raises them. The bias is capped so one click cannot break moderation.
 */
export async function recordBotFeedback(input: {
  direction: 'harsher' | 'softer';
  note?: string;
  accountId?: string | null;
  actor?: string | null;
}): Promise<ModerationBotState> {
  await ensureModerationSchema();
  const current = await getBotState();
  const step = 0.08;
  const bias = Math.max(-1, Math.min(1, current.bias + (input.direction === 'harsher' ? step : -step)));
  const next = await saveBotState({
    ...current,
    bias,
    outcomes: current.outcomes + 1,
    adjustments: current.adjustments + 1,
    lastReason: input.note ?? (input.direction === 'harsher' ? 'Staff asked for stricter moderation.' : 'Staff asked for softer moderation.'),
  });
  await logAudit(input.accountId ?? null, 'moderation_bot_feedback', {
    direction: input.direction,
    bias: next.bias,
    actor: input.actor ?? null,
    note: input.note ?? null,
  });
  return next;
}

/** Learns from a staff decision with no UI click: compare the bot choice to what staff did. */
export async function learnFromStaffDecision(input: {
  direction: 'harsher' | 'softer';
  accountId?: string | null;
  note: string;
  actor?: string | null;
}): Promise<void> {
  await ensureModerationSchema();
  const current = await getBotState();
  const step = input.direction === 'harsher' ? 0.05 : -0.08;
  const bias = Math.max(-1, Math.min(1, current.bias + step));
  await saveBotState({
    ...current,
    bias,
    outcomes: current.outcomes + 1,
    adjustments: current.adjustments + 1,
    lastReason: input.note,
    updatedAt: new Date().toISOString(),
  });
  await logAudit(input.accountId ?? null, 'moderation_bot_learned', {
    direction: input.direction,
    bias,
    actor: input.actor ?? null,
    note: input.note,
  }).catch(() => undefined);
}

type AutoBotResult = {
  action: BotAction | 'none';
  applied: boolean;
  reason: string | null;
  warnings: number;
  status?: string;
  holdOffers?: boolean;
};

const STATUS_RANK: Record<string, number> = { active: 0, timeout: 1, frozen: 2, suspended: 3, banned: 4 };

const ACTION_STATUS: Record<Exclude<BotAction, 'hold_offers'>, 'timeout' | 'frozen' | 'suspended' | 'banned'> = {
  timeout: 'timeout',
  freeze: 'frozen',
  suspend: 'suspended',
  ban: 'banned',
};

function durationFor(action: Exclude<BotAction, 'hold_offers'>, settings: Awaited<ReturnType<typeof getModerationSettings>>) {
  if (action === 'timeout') return { minutes: settings.botTimeoutMinutes, hours: 0 };
  if (action === 'freeze') return { minutes: 0, hours: settings.botFreezeHours };
  if (action === 'suspend') return { minutes: 0, hours: settings.botSuspendHours };
  return { minutes: 0, hours: settings.botBanHours };
}

/**
 * Runs the auto-moderation bot for one account. It uses the account's warning
 * count and the learned bias. It only escalates an active regular user, so it
 * never downgrades a manual ban or acts on staff accounts.
 */
export async function evaluateAutoBot(input: {
  accountId: string;
  actor?: string | null;
  actorUsername?: string | null;
  note?: string;
}): Promise<AutoBotResult> {
  await ensureModerationSchema();
  const settings = await getModerationSettings().catch(() => null);
  if (!settings || !settings.autoBotEnabled) {
    return { action: 'none', applied: false, reason: null, warnings: 0 };
  }
  const bot = await getBotState();
  const row = await one<{
    id: string;
    username: string;
    role: string;
    status: string;
    warning_count: number | null;
    risk_score: number | null;
    hold_offers: boolean | null;
  }>(
    `select id, username, role, status, warning_count, risk_score, hold_offers
       from accounts where id = $1`,
    [input.accountId],
  ).catch(() => null);
  if (!row) return { action: 'none', applied: false, reason: null, warnings: 0 };
  const warnings = Math.max(0, Number(row.warning_count ?? 0));
  if (row.role !== 'user') return { action: 'none', applied: false, reason: null, warnings };

  const decision = botActionForWarnings(settings, warnings, bot.bias);
  if (!decision) return { action: 'none', applied: false, reason: null, warnings };

  if (decision.action === 'hold_offers') {
    if (row.hold_offers) {
      return { action: 'hold_offers', applied: false, reason: decision.reason, warnings, holdOffers: true };
    }
    await query(`update accounts set hold_offers = true, updated_at = now() where id = $1`, [row.id]);
    await query(
      `insert into mod_actions (admin_id, target_account_id, action, reason, meta)
       values (null, $1, 'auto_bot_hold_offers', $2, $3::jsonb)`,
      [row.id, decision.reason, JSON.stringify({ warnings, bias: bot.bias, automated: true })],
    ).catch(() => undefined);
    await notify({
      accountId: row.id,
      type: 'system',
      title: 'Offers held for review',
      body: 'Your offers will be checked by a moderator before they credit. This is automatic after warnings on your account.',
      url: '/dashboard/offers',
      priority: 'high',
      toastKey: `bot-hold:${row.id}`,
      bypassPrefs: true,
    }).catch(() => undefined);
    await publish(row.id, 'account_status', {
      status: row.status,
      reason: decision.reason,
      statusUntil: null,
    });
    await publishStaffRefresh('auto_bot_hold_offers', row.id).catch(() => undefined);
    await saveBotState({
      ...bot,
      outcomes: bot.outcomes + 1,
      lastAction: 'hold_offers',
      lastAccountId: row.id,
      lastUsername: row.username,
      lastReason: decision.reason,
      lastAt: new Date().toISOString(),
    });
    await raiseOwnerAlert({
      kind: 'moderation',
      severity: 'info',
      title: `Auto bot held offers · ${row.username}`,
      body: `${decision.reason} Warning count: ${warnings}.`,
      url: '/dashboard/admin/users',
      accountId: row.id,
      meta: { actor: 'auto-bot', action: 'auto_bot_hold_offers', warnings, automated: true },
      dedupeKey: `bot-hold:${row.id}:${warnings}`,
    });
    await logAudit(row.id, 'auto_hold', {
      automated: true,
      action: 'hold_offers',
      warnings,
      reason: decision.reason,
    }).catch(() => undefined);
    return { action: 'hold_offers', applied: true, reason: decision.reason, warnings, holdOffers: true };
  }

  const status = ACTION_STATUS[decision.action];
  const currentRank = STATUS_RANK[row.status] ?? 0;
  const nextRank = STATUS_RANK[status] ?? 0;
  if (currentRank >= nextRank) {
    return { action: decision.action, applied: false, reason: decision.reason, warnings, status: row.status };
  }

  const duration = durationFor(decision.action, settings);
  const until =
    decision.action === 'timeout'
      ? new Date(Date.now() + Math.max(1, duration.minutes) * 60_000)
      : duration.hours > 0
        ? new Date(Date.now() + duration.hours * 3_600_000)
        : null;
  const untilIso = until?.toISOString() ?? null;

  await query(
    `update accounts
        set status = $2, status_reason = $3, status_until = $4, updated_at = now()
      where id = $1 and role = 'user'`,
    [row.id, status, decision.reason, until],
  );
  if (status === 'banned' || status === 'suspended') {
    await deleteSessions(row.id).catch(() => undefined);
  }
  await query(
    `insert into mod_actions (admin_id, target_account_id, action, reason, meta)
     values (null, $1, $2, $3, $4::jsonb)`,
    [
      row.id,
      `auto_bot_${decision.action}`,
      decision.reason,
      JSON.stringify({ warnings, bias: bot.bias, automated: true, status, statusUntil: untilIso, actor: input.actor ?? null }),
    ],
  ).catch(() => undefined);

  await publish(row.id, 'account_status', {
    status,
    reason: decision.reason,
    until: untilIso,
    statusUntil: untilIso,
  }).catch(() => undefined);
  await publishStaffRefresh(`auto_bot_${decision.action}`, row.id).catch(() => undefined);

  const label =
    status === 'banned'
      ? 'banned'
      : status === 'suspended'
        ? 'suspended'
        : status === 'timeout'
          ? 'put on a timeout'
          : 'frozen';
  await notify({
    accountId: row.id,
    type: 'system',
    title: `Account ${label} by auto moderation`,
    body: `${decision.reason}${untilIso ? ` Access returns automatically after ${untilIso.slice(0, 16).replace('T', ' ')} UTC.` : ' Open your status page for the appeal details.'}`,
    url: `/suspended?state=${status === 'frozen' ? 'frozen' : status === 'suspended' ? 'suspended' : status === 'banned' ? 'banned' : 'timeout'}`,
    priority: 'high',
    toastKey: `bot-status:${decision.action}:${row.id}`,
    bypassPrefs: true,
  }).catch(() => undefined);

  await raiseOwnerAlert({
    kind: 'moderation',
    severity: status === 'banned' ? 'critical' : 'warning',
    title: `Auto bot ${label} · ${row.username}`,
    body: `${decision.reason} Warning count: ${warnings}. Learned bias: ${bot.bias >= 0 ? '+' : ''}${bot.bias.toFixed(2)}.`,
    url: '/dashboard/admin/users',
    accountId: row.id,
    meta: {
      actor: 'auto-bot',
      action: `auto_bot_${decision.action}`,
      warnings,
      status,
      until: untilIso,
      automated: true,
      bias: bot.bias,
    },
    dedupeKey: `bot-action:${row.id}:${decision.action}:${warnings}`,
  });

  await saveBotState({
    ...bot,
    outcomes: bot.outcomes + 1,
    lastAction: decision.action,
    lastAccountId: row.id,
    lastUsername: row.username,
    lastReason: decision.reason,
    lastAt: new Date().toISOString(),
  });
  await logAudit(row.id, 'auto_hold', {
    automated: true,
    action: decision.action,
    status,
    warnings,
    until: untilIso,
    reason: decision.reason,
    bias: bot.bias,
    actor: input.actor ?? null,
  }).catch(() => undefined);

  return { action: decision.action, applied: true, reason: decision.reason, warnings, status };
}

export type { AutoBotResult };

/** Notifies every open staff console to refresh after an automated change. */
async function publishStaffRefresh(action: string, targetId: string | null) {
  const staff = await query<{ id: string }>(
    `select id from accounts where role in ('owner', 'admin', 'mod')`,
  ).catch(() => []);
  await Promise.allSettled(staff.map((row) => publish(row.id, 'admin_users_changed', { action, targetId })));
}

export async function getBotSummary(): Promise<ModerationBotSummary> {
  const [state, settings] = await Promise.all([
    getBotState().catch(() => ({ ...DEFAULT_BOT_STATE })),
    getModerationSettings().catch(() => null),
  ]);
  const recent = await query<{
    id: number;
    action: string;
    reason: string | null;
    created_at: string;
    username: string | null;
  }>(
    `select m.id::float8 as id, m.action, m.reason, m.created_at, a.username
       from mod_actions m
       left join accounts a on a.id = m.target_account_id
      where m.action like 'auto_bot_%'
      order by m.created_at desc
      limit 8`,
  ).catch(() => []);
  return {
    ...state,
    recent: recent.map((row) => ({
      id: Number(row.id),
      action: String(row.action),
      reason: row.reason ?? '',
      username: row.username ?? 'Unknown',
      createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
    })),
    thresholds: settings
      ? {
          hold: settings.botHoldAtWarnings,
          timeout: settings.botTimeoutAtWarnings,
          freeze: settings.botFreezeAtWarnings,
          suspend: settings.botSuspendAtWarnings,
          ban: settings.botBanAtWarnings,
        }
      : null,
  };
}
