import { one, query } from './db';
import { publish } from './realtime';
import { isAccountOnPage } from './presence';
import { pushConfigured, sendPushToAccount, withinQuietHours, type PushAction } from './push';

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
};

export type Prefs = {
  login_alerts: boolean;
  cashout_updates: boolean;
  offer_updates: boolean;
  bonus_alerts: boolean;
  marketing: boolean;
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

export async function getPrefs(accountId: string): Promise<Prefs> {
  const row = await one<Prefs>(
    `select login_alerts, cashout_updates, offer_updates, bonus_alerts, marketing, push_enabled,
            quiet_hours_enabled, quiet_hours_start, quiet_hours_end, timezone, login_approval_enabled,
            sponsored_ads, weekly_goal_cents
       from notification_prefs where account_id = $1`,
    [accountId],
  ).catch(async (error: any) => {
    // A database that predates a preference column must still render settings;
    // the missing value then falls back to the default below.
    if (error?.code !== '42703') throw error;
    console.warn('[prefs] a preference column is missing; run `npm run db:push`', error?.message);
    return one<Prefs>(
      `select login_alerts, cashout_updates, offer_updates, bonus_alerts, marketing, push_enabled,
              quiet_hours_enabled, quiet_hours_start, quiet_hours_end, timezone, login_approval_enabled,
              weekly_goal_cents
         from notification_prefs where account_id = $1`,
      [accountId],
    );
  });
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
  // Someone with the app or site open in front of them already gets the live
  // toast (with its sound). A system notification on top of that is noise, so
  // routine pushes are skipped while a visible, focused tab is beating. Urgent
  // ones — payout failures, security prompts — still go out.
  const onPage = isUrgent ? false : await isAccountOnPage(input.accountId).catch(() => false);

  // Push is decided per device by the service worker, which skips showing a
  // notification when *that* browser has a focused tab. Suppressing server-side
  // on "any tab of the account is focused" silently stopped delivery to every
  // other device, so a phone never buzzed while a laptop had the site open.
  if (input.push !== false && prefs.push_enabled && pushConfigured() && !quiet && !onPage) {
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
        tag: `${input.type}-${row.id}`.slice(0, 32),
        notificationId: row.id,
        kind: input.type,
        badgeCount: badgeCount > 0 ? badgeCount : undefined,
        requireInteraction: isUrgent,
        renotify: isUrgent,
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
