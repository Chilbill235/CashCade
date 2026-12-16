import { one, query } from './db';
import { publish } from './realtime';
import { pushConfigured, sendPushToAccount, withinQuietHours, type PushAction } from './push';
import { notifyUserOnTelegram } from './telegram-otp';

export type NotificationType = 'login' | 'cashout' | 'offer' | 'bonus' | 'system' | 'marketing';

export type NotifyInput = {
  accountId: string;
  type: NotificationType;
  title: string;
  body: string;
  url?: string;
  icon?: string;
  priority?: 'low' | 'normal' | 'high';
  dedupeKey?: string;
  /** Matches a locally-shown toast so the live stream does not show it twice. */
  toastKey?: string;
  push?: boolean;
  actions?: PushAction[];
  /** Security prompts ignore per-type preferences; they must always be seen. */
  bypassPrefs?: boolean;
  /** Do not push to the device that performed the action. */
  excludeDeviceId?: string | null;
  /** Skip the linked Telegram mirror when Telegram itself triggered the event. */
  suppressTelegram?: boolean;
};

export type Prefs = {
  login_alerts: boolean;
  cashout_updates: boolean;
  offer_updates: boolean;
  bonus_alerts: boolean;
  marketing: boolean;
  promo_emails: boolean;
  push_enabled: boolean;
  quiet_hours_enabled: boolean;
  quiet_hours_start: number;
  quiet_hours_end: number;
  timezone: string;
  login_approval_enabled: boolean;
  sponsored_ads: boolean;
  weekly_goal_cents: number;
};

const DEFAULT_PREFS: Prefs = {
  login_alerts: true,
  cashout_updates: true,
  offer_updates: true,
  bonus_alerts: true,
  marketing: false,
  promo_emails: false,
  push_enabled: true,
  quiet_hours_enabled: false,
  quiet_hours_start: 22,
  quiet_hours_end: 8,
  timezone: 'UTC',
  login_approval_enabled: true,
  sponsored_ads: true,
  weekly_goal_cents: 0,
};

const PREF_FOR_TYPE: Record<NotificationType, keyof Prefs> = {
  login: 'login_alerts',
  cashout: 'cashout_updates',
  offer: 'offer_updates',
  bonus: 'bonus_alerts',
  system: 'offer_updates',
  marketing: 'marketing',
};

const PREF_COLUMNS = `
  login_alerts boolean not null default true,
  cashout_updates boolean not null default true,
  offer_updates boolean not null default true,
  bonus_alerts boolean not null default true,
  marketing boolean not null default false,
  promo_emails boolean not null default false,
  push_enabled boolean not null default true,
  quiet_hours_enabled boolean not null default false,
  quiet_hours_start integer not null default 22,
  quiet_hours_end integer not null default 8,
  timezone text not null default 'UTC',
  login_approval_enabled boolean not null default true,
  sponsored_ads boolean not null default true,
  weekly_goal_cents bigint not null default 0,
  updated_at timestamptz not null default now()`;

let schemaReady: Promise<void> | null = null;

/**
 * Preferences used to fail silently on a database that had not been migrated:
 * the SELECT dropped the unknown column and merged defaults, while the PATCH
 * threw 42703 and rolled the switch back in the UI. That is why "sponsored ads"
 * could read false in settings while /api/ads still said allowed. Heal the
 * table in place (cheap, IF NOT EXISTS) the first time we notice a gap.
 */
export function ensurePrefsSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      try {
        await query(`create table if not exists notification_prefs (account_id uuid primary key)`);
        await query(
          `alter table notification_prefs ${PREF_COLUMNS.split(',')
            .map((column) => `add column if not exists ${column.trim()}`)
            .join(', ')},
           add column if not exists account_id uuid`,
        );
        // Accounts created before the row was written (or through a path that
        // skipped it) had no preferences at all: every PATCH updated zero rows
        // and still returned 200, so switches like "sponsored ads" never stuck.
        // Backfill once so every account has a real row to write to.
        await query(
          `insert into notification_prefs (account_id)
           select id from accounts
           on conflict (account_id) do nothing`,
        );
      } catch (error: any) {
        // A read-only role cannot heal the schema. Callers still fall back to
        // defaults, so the app keeps working instead of throwing here.
        console.warn('[prefs] schema check failed (run `npm run db:push`)', error?.message ?? error);
      }
    })();
  }
  return schemaReady;
}

/** Every account needs a prefs row; an UPDATE with no row silently does nothing. */
export async function ensurePrefsRow(accountId: string): Promise<void> {
  await query(`insert into notification_prefs (account_id) values ($1) on conflict (account_id) do nothing`, [
    accountId,
  ]).catch(() => undefined);
}

const PREF_SELECT = `select login_alerts, cashout_updates, offer_updates, bonus_alerts, marketing, promo_emails, push_enabled,
            quiet_hours_enabled, quiet_hours_start, quiet_hours_end, timezone, login_approval_enabled,
            sponsored_ads, weekly_goal_cents
       from notification_prefs where account_id = $1`;

export async function getPrefs(accountId: string): Promise<Prefs> {
  let row: Prefs | null = null;
  try {
    row = await one<Prefs>(PREF_SELECT, [accountId]);
  } catch (error: any) {
    if (error?.code !== '42703') throw error;
    // Missing column: heal once, then re-read the full row so the stored
    // preference (not the default) is returned.
    await ensurePrefsSchema();
    row = await one<Prefs>(PREF_SELECT, [accountId]).catch((again) => {
      console.warn('[prefs] preference read failed', again?.message ?? again);
      return null;
    });
  }
  if (!row) {
    // No row yet: create it, then read it back so callers get stored values
    // instead of defaults that writes could never change.
    await ensurePrefsRow(accountId);
    row = await one<Prefs>(PREF_SELECT, [accountId]).catch(() => null);
  }
  return row ? { ...DEFAULT_PREFS, ...row } : DEFAULT_PREFS;
}

// Every push gets two tappable buttons where the OS supports them (Chrome on
// Android renders both, Safari renders none). "dismiss" was replaced with
// mark_read everywhere: closing a notification and *doing* something look the
// same on the lock screen, but only one of them updates the badge.
const DEFAULT_ACTIONS: Record<string, PushAction[]> = {
  cashout: [
    { action: 'open', title: 'Track payout' },
    { action: 'mark_read', title: 'Got it' },
  ],
  login: [
    { action: 'open', title: 'Review session' },
    { action: 'mark_read', title: 'That was me' },
  ],
  offer: [
    { action: 'open', title: 'View credit' },
    { action: 'mark_read', title: 'Got it' },
  ],
  bonus: [
    { action: 'open', title: 'Open rewards' },
    { action: 'mark_read', title: 'Got it' },
  ],
  system: [
    { action: 'open', title: 'View message' },
    { action: 'mark_read', title: 'Got it' },
  ],
  marketing: [
    { action: 'open', title: 'Open' },
    { action: 'mark_read', title: 'Dismiss' },
  ],
};

export async function notify(input: NotifyInput): Promise<string | null> {
  let prefs: Prefs;
  try {
    prefs = await getPrefs(input.accountId);
  } catch {
    prefs = DEFAULT_PREFS;
  }

  if (!input.bypassPrefs && !prefs[PREF_FOR_TYPE[input.type]]) return null;

  const conflict = input.dedupeKey
    ? `on conflict (account_id, dedupe_key) where dedupe_key is not null do nothing`
    : '';

  let row: { id: string } | null = null;
  try {
    const rows = await query<{ id: string }>(
      `insert into notifications (account_id, type, title, body, url, icon, priority, dedupe_key)
       values ($1, $2, $3, $4, $5, $6, $7, $8)
       ${conflict}
       returning id`,
      [
        input.accountId,
        input.type,
        input.title,
        input.body,
        input.url ?? null,
        input.icon ?? null,
        input.priority ?? 'normal',
        input.dedupeKey ?? null,
      ],
    );
    row = rows[0] ?? null;
  } catch (error) {
    console.warn('[notify] insert failed', error);
    return null;
  }
  if (!row) return null;

  await publish(input.accountId, 'notification', {
    id: row.id,
    type: input.type,
    title: input.title,
    body: input.body,
    url: input.url ?? null,
    priority: input.priority ?? 'normal',
    toastKey: input.toastKey ?? null,
  });

  const isUrgent = input.priority === 'high';
  const quiet = withinQuietHours(prefs) && !isUrgent;

  // Push is decided per device by the service worker, which skips the on-screen
  // banner when *that* browser has a visible tab. Never suppress server-side
  // because some tab somewhere is open: that silently stopped delivery to every
  // other device, so a phone never buzzed while a laptop had the site open.
  // (Presence is still used for routing approvals, not for muting.)
  if (input.push !== false && prefs.push_enabled && pushConfigured() && !quiet) {
    // The unread count travels with the push so the app icon badge is correct
    // even when the app is closed (the open-app path updates it live anyway).
    const unreadRow = await one<{ count: number }>(
      `select count(*)::float8 as count from notifications where account_id = $1 and read_at is null`,
      [input.accountId],
    ).catch(() => null);
    const badgeCount = Number(unreadRow?.count ?? 0);
    // Push is a second channel: a failing push service must never fail the
    // cashout, offer credit or login that triggered this notification.
    await sendPushToAccount(
      input.accountId,
      {
        title: input.title,
        body: input.body,
        url: input.url ?? '/dashboard',
        icon: input.icon,
        tag: `${input.type}-${row.id}`.slice(0, 32),
        notificationId: row.id,
        kind: input.type,
        badgeCount: badgeCount > 0 ? badgeCount : undefined,
        requireInteraction: isUrgent,
        renotify: isUrgent,
        important: isUrgent || input.type === 'cashout' || input.type === 'login',
        actions: input.actions ??
          DEFAULT_ACTIONS[input.type] ?? [
            { action: 'open', title: 'Open' },
            { action: 'mark_read', title: 'Got it' },
          ],
      },
      { priority: isUrgent ? 'high' : 'normal', excludeDeviceId: input.excludeDeviceId ?? null },
    ).catch((error) => {
      console.warn('[notify] push delivery failed', error);
      return null;
    });
  }

  // Mirror payout and sign-in alerts to linked Telegram chats as a free side channel.
  if (
    input.push !== false &&
    !input.suppressTelegram &&
    (input.type === 'cashout' || input.type === 'login' || isUrgent)
  ) {
    void notifyUserOnTelegram(input.accountId, {
      title: input.title,
      body: input.body,
      buttonLabel: input.url
        ? input.type === 'cashout'
          ? 'View Payout ↗'
          : input.type === 'login'
            ? 'Review Session ↗'
            : 'Open App ↗'
        : undefined,
      buttonUrl: input.url,
    }).catch(() => false);
  }

  return row.id;
}

export async function clearNotifications(accountId: string, ids?: string[]): Promise<number> {
  // An explicit empty list must delete nothing — only an absent list means
  // "clear everything".
  if (Array.isArray(ids) && !ids.length) return 0;
  const rows = Array.isArray(ids)
    ? await query<{ id: string }>(
        `delete from notifications where account_id = $1 and id = any($2::uuid[]) returning id`,
        [accountId, ids],
      )
    : await query<{ id: string }>(`delete from notifications where account_id = $1 returning id`, [
        accountId,
      ]);
  if (rows.length) await publish(accountId, 'notifications_cleared', { count: rows.length });
  return rows.length;
}

export async function markNotificationsRead(accountId: string, ids?: string[]): Promise<number> {
  const rows = Array.isArray(ids) && ids.length
    ? await query<{ id: string }>(
        `update notifications set read_at = now()
          where account_id = $1 and read_at is null and id = any($2::uuid[])
          returning id`,
        [accountId, ids],
      )
    : await query<{ id: string }>(
        `update notifications set read_at = now() where account_id = $1 and read_at is null returning id`,
        [accountId],
      );
  await publish(accountId, 'notifications_read', { count: rows.length });
  return rows.length;
}
