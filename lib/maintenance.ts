import { one, query, relationExists } from './db';
import { publish } from './realtime';
import type { Account } from './auth';

const MAINTENANCE_KEY = 'maintenance';
/**
 * Very short cache. Every status endpoint reads through `getMaintenanceSettings`
 * with `fresh: true` so an admin toggle is visible on the next request — no
 * stale 5s window where clients kept seeing the old ON/OFF state.
 */
const SETTINGS_TTL_MS = 500;
const MOD_CACHE_TTL_MS = 60_000;

export type MaintenanceSettings = {
  enabled: boolean;
  title: string;
  message: string;
  /** When set, the page shows a live countdown. Null means no ETA. */
  endsAt: string | null;
  /** Senior moderators may bypass when this is true. Owners always bypass. */
  allowStaff: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
  updatedById: string | null;
};

const DEFAULTS: MaintenanceSettings = {
  enabled: false,
  title: 'Cashcade is under maintenance',
  message: 'We are upgrading Cashcade to make it faster and safer. Please come back soon.',
  endsAt: null,
  allowStaff: true,
  updatedAt: null,
  updatedBy: null,
  updatedById: null,
};

let cache: { value: MaintenanceSettings; expiresAt: number } | null = null;
const modSinceCache = new Map<string, { value: string; expiresAt: number }>();
let stateTableReady: Promise<void> | null = null;

/** Keeps maintenance working even on a database that never ran the ads setup. */
async function ensureStateTable(): Promise<void> {
  if (!stateTableReady) {
    stateTableReady = (async () => {
      if (await relationExists('public.provider_state')) return;
      await query(
        `create table if not exists provider_state (
           key text primary key,
           value jsonb not null,
           updated_at timestamptz not null default now()
         )`,
      );
    })().catch((error) => {
      stateTableReady = null;
      throw error;
    });
  }
  await stateTableReady;
}

function cleanText(value: unknown, max: number, fallback: string): string {
  const text = typeof value === 'string' ? value.trim().slice(0, max) : '';
  return text || fallback;
}

function cleanIso(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const time = Date.parse(value);
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function normalise(stored: Partial<MaintenanceSettings> | null | undefined): MaintenanceSettings {
  const value = stored ?? {};
  return {
    enabled: value.enabled === true,
    title: cleanText(value.title, 80, DEFAULTS.title),
    message: cleanText(value.message, 420, DEFAULTS.message),
    endsAt: cleanIso(value.endsAt),
    allowStaff: value.allowStaff !== false,
    updatedAt: cleanIso(value.updatedAt),
    updatedBy: typeof value.updatedBy === 'string' && value.updatedBy.trim() ? value.updatedBy.trim().slice(0, 80) : null,
    updatedById: typeof value.updatedById === 'string' && value.updatedById.trim() ? value.updatedById.trim() : null,
  };
}

export function clearMaintenanceCache() {
  cache = null;
}

export async function getMaintenanceSettings(options?: { fresh?: boolean }): Promise<MaintenanceSettings> {
  if (options?.fresh) cache = null;
  if (cache && cache.expiresAt > Date.now()) {
    const cached = cache.value;
    // A cached window can pass its end time too; never serve a stale ON value.
    if (!(cached.enabled && cached.endsAt && Date.parse(cached.endsAt) <= Date.now())) {
      return cached;
    }
    cache = null;
  }
  try {
    await ensureStateTable();
    const row = await one<{ value: Partial<MaintenanceSettings> | null }>(
      `select value from provider_state where key = $1`,
      [MAINTENANCE_KEY],
    );
    const value = normalise(row?.value);
    // A scheduled maintenance window ends by itself. Without this check the
    // flag stayed on forever after the countdown hit zero and every user kept
    // seeing the maintenance page until an admin turned it off by hand.
    if (value.enabled && value.endsAt && Date.parse(value.endsAt) <= Date.now()) {
      const ended: MaintenanceSettings = {
        ...value,
        enabled: false,
        updatedAt: new Date().toISOString(),
        updatedBy: value.updatedBy ? `${value.updatedBy} · auto-ended` : 'auto-ended',
      };
      cache = { value: ended, expiresAt: Date.now() + SETTINGS_TTL_MS };
      try {
        await query(
          `update provider_state set value = $2::jsonb, updated_at = now() where key = $1`,
          [MAINTENANCE_KEY, JSON.stringify(ended)],
        );
        await publish(null, 'maintenance_updated', { ...ended });
      } catch {
        /* the normalised value still unblocks users */
      }
      return ended;
    }
    cache = { value, expiresAt: Date.now() + SETTINGS_TTL_MS };
    return value;
  } catch {
    return DEFAULTS;
  }
}

export async function updateMaintenanceSettings(
  patch: Partial<Pick<MaintenanceSettings, 'enabled' | 'title' | 'message' | 'endsAt' | 'allowStaff'>>,
  actor: Pick<Account, 'id' | 'username'>,
): Promise<MaintenanceSettings> {
  const current = await getMaintenanceSettings({ fresh: true });
  const next: MaintenanceSettings = {
    enabled: patch.enabled ?? current.enabled,
    title: patch.title !== undefined ? cleanText(patch.title, 80, DEFAULTS.title) : current.title,
    message: patch.message !== undefined ? cleanText(patch.message, 420, DEFAULTS.message) : current.message,
    endsAt: patch.endsAt !== undefined ? cleanIso(patch.endsAt) : current.endsAt,
    allowStaff: patch.allowStaff ?? current.allowStaff,
    updatedAt: new Date().toISOString(),
    updatedBy: actor.username,
    updatedById: actor.id,
  };
  // Never store an enabled window whose end time has already passed.
  if (next.enabled && next.endsAt && Date.parse(next.endsAt) <= Date.now()) {
    next.enabled = false;
  }

  await ensureStateTable();
  await query(
    `insert into provider_state (key, value, updated_at)
     values ($1, $2::jsonb, now())
     on conflict (key) do update set value = excluded.value, updated_at = now()`,
    [MAINTENANCE_KEY, JSON.stringify(next)],
  );
  cache = { value: next, expiresAt: Date.now() + SETTINGS_TTL_MS };
  await publish(null, 'maintenance_updated', { ...next });
  return next;
}

/**
 * The current moderator tenure start. Promotions are written to mod_actions,
 * so the latest promotion to `mod` is the start of the current term. Accounts
 * that became moderators before that log existed fall back to account age.
 */
export async function getModSince(account: Pick<Account, 'id' | 'created_at'>): Promise<string> {
  const cached = modSinceCache.get(account.id);
  if (cached && cached.expiresAt > Date.now()) return cached.value;

  let since: string | null = null;
  try {
    const row = await one<{ created_at: string | null }>(
      `select created_at
         from mod_actions
        where target_account_id = $1
          and action = 'set_role'
          and meta->>'role' = 'mod'
        order by created_at desc
        limit 1`,
      [account.id],
    );
    since = row?.created_at ? new Date(row.created_at).toISOString() : null;
  } catch {
    since = null;
  }

  const value = since ?? new Date(account.created_at).toISOString();
  modSinceCache.set(account.id, { value, expiresAt: Date.now() + MOD_CACHE_TTL_MS });
  return value;
}

export async function isSeniorModerator(account: Pick<Account, 'id' | 'role' | 'created_at'> | null | undefined): Promise<boolean> {
  if (!account || account.role !== 'mod') return false;
  const since = await getModSince(account);
  const cutoff = new Date();
  cutoff.setMonth(cutoff.getMonth() - 5);
  return new Date(since).getTime() <= cutoff.getTime();
}

export async function modTenureMonths(account: Pick<Account, 'id' | 'role' | 'created_at'> | null | undefined): Promise<number | null> {
  if (!account || account.role !== 'mod') return null;
  const since = new Date(await getModSince(account));
  const now = new Date();
  let months = (now.getFullYear() - since.getFullYear()) * 12 + (now.getMonth() - since.getMonth());
  if (now.getDate() < since.getDate()) months -= 1;
  return Math.max(0, months);
}

/** Owners and admins always can. Moderators unlock this after five months of service. */
export async function canManageMaintenance(
  account: Pick<Account, 'id' | 'role' | 'created_at'> | null | undefined,
): Promise<boolean> {
  if (!account) return false;
  if (account.role === 'owner' || account.role === 'admin') return true;
  return isSeniorModerator(account);
}

/** Owners and admins bypass maintenance. Senior moderators bypass while allowed. */
export async function isMaintenanceBypass(
  account: Pick<Account, 'id' | 'role' | 'created_at'> | null | undefined,
  settings?: MaintenanceSettings,
): Promise<boolean> {
  const active = settings ?? (await getMaintenanceSettings());
  if (!active.enabled) return true;
  if (!account) return false;
  if (account.role === 'owner' || account.role === 'admin') return true;
  if (!active.allowStaff) return false;
  return isSeniorModerator(account);
}
