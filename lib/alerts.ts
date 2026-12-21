import { one, query } from './db';
import { sendPushToAccount } from './push';
import { publish } from './realtime';

export type OwnerAlertSeverity = 'info' | 'success' | 'warning' | 'critical';

export type OwnerAlert = {
  id: number;
  kind: string;
  severity: OwnerAlertSeverity;
  title: string;
  body: string;
  url: string | null;
  accountId: string | null;
  readAt: string | null;
  createdAt: string;
  /** Structured facts behind the alert: actor, target, reason, amount, IP. */
  meta: Record<string, unknown>;
};

const iso = (value: unknown) => new Date(value as string).toISOString();

function mapAlert(row: any): OwnerAlert {
  return {
    id: Number(row.id),
    kind: row.kind,
    severity: (row.severity ?? 'info') as OwnerAlertSeverity,
    title: row.title,
    body: row.body,
    url: row.url ?? null,
    accountId: row.account_id ?? null,
    readAt: row.read_at ? iso(row.read_at) : null,
    createdAt: iso(row.created_at),
    meta: row.meta && typeof row.meta === 'object' ? row.meta : {},
  };
}

/**
 * Writes one owner alert. Never throws: an alert failing must not roll back the
 * signup, payout or offer credit that triggered it.
 */
export async function raiseOwnerAlert(input: {
  kind: string;
  title: string;
  body: string;
  severity?: OwnerAlertSeverity;
  url?: string | null;
  accountId?: string | null;
  dedupeKey?: string | null;
  meta?: Record<string, unknown>;
  /**
   * Push this alert to the triggering account as well. It is the right default
   * for money movement: when the owner is the one cashing out, their own phone
   * still needs the prompt. Otherwise the trigger account is skipped because it
   * already receives its own user notification.
   */
  includeAccount?: boolean;
}): Promise<number | null> {
  try {
    const rows = await query<{ id: number }>(
      `insert into owner_alerts (kind, severity, title, body, url, account_id, dedupe_key, meta)
       values ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
       on conflict (dedupe_key) where dedupe_key is not null do nothing
       returning id::float8 as id`,
      [
        input.kind,
        input.severity ?? 'info',
        input.title,
        input.body,
        input.url ?? null,
        input.accountId ?? null,
        input.dedupeKey ?? null,
        JSON.stringify(input.meta ?? {}),
      ],
    );
    const id = rows[0] ? Number(rows[0].id) : null;

    // Push to every owner device that has notifications enabled. The in-app feed
    // is still the source of truth, so a failed push never loses an alert.
    if (id) {
      try {
        // Do not push the owner alert back to the account that triggered it:
        // that account already receives its own user notification, so sending
        // both would be a duplicate — unless the alert is about that account's
        // own money moving, where the prompt is the point.
        const owners = await query<{ id: string }>(
          `select id from accounts
            where role = 'owner'
              and ($1::uuid is null or $2::boolean or id <> $1::uuid)`,
          [input.accountId ?? null, input.includeAccount === true],
        );
        await Promise.allSettled(
          owners.map(async (owner) => {
            await publish(owner.id, 'owner_alert', {
              id,
              title: input.title,
              severity: input.severity ?? 'info',
            });
            // Always send the push; the service worker suppresses the OS banner
            // only when a Cashcade window is focused and shows the in-app toast
            // instead. Server-side presence checks swallowed alerts on every
            // other device (for example the phone) whenever a laptop tab was open.
            await sendPushToAccount(
              owner.id,
              {
                title: input.title,
                body: input.body,
                url: input.url ?? '/dashboard/admin/alerts',
                // Unique per alert so a second alert does not silently replace
                // the first one on the phone's lock screen.
                tag: `owner-alert-${id}`.slice(0, 32),
                icon: '/icon.svg',
                kind: 'system',
                requireInteraction: input.severity === 'critical',
                renotify: input.severity === 'critical',
                actions: [{ action: 'open', title: input.includeAccount ? 'Open payout' : 'Open console' }],
              },
              { priority: input.severity === 'critical' || input.severity === 'warning' ? 'high' : 'normal' },
            );
          }),
        );
      } catch (error) {
        console.warn('[alerts] owner push failed', error);
      }
    }

    return id;
  } catch (error) {
    console.warn('[alerts] owner alert failed', error);
    return null;
  }
}

let lastAlertSweepAt = 0;

/** Old read alerts are removed after 7 days, and any alert after 30 days. */
async function sweepOwnerAlerts(): Promise<void> {
  if (Date.now() - lastAlertSweepAt < 60 * 60_000) return;
  lastAlertSweepAt = Date.now();
  await query(
    `delete from owner_alerts
      where (read_at is not null and read_at < now() - interval '7 days')
         or created_at < now() - interval '30 days'`,
  ).catch(() => undefined);
}

export async function getOwnerAlerts(limit = 50): Promise<OwnerAlert[]> {
  await sweepOwnerAlerts();
  const rows = await query<any>(
    `select id::float8 as id, kind, severity, title, body, url, account_id, read_at, created_at, meta
       from owner_alerts
      order by created_at desc
      limit $1`,
    [limit],
  );
  return rows.map(mapAlert);
}

export async function getOwnerAlertCount(): Promise<{ unread: number; total: number }> {
  await sweepOwnerAlerts();
  const row = await one<{ unread: number; total: number }>(
    `select count(*) filter (where read_at is null)::int as unread,
            count(*)::int as total
       from owner_alerts`,
  );
  return { unread: Number(row?.unread ?? 0), total: Number(row?.total ?? 0) };
}

export async function clearOwnerAlerts(ids?: number[]): Promise<number> {
  const rows = Array.isArray(ids) && ids.length
    ? await query<{ id: number }>(
        `delete from owner_alerts where id = any($1::bigint[]) returning id`,
        [ids],
      )
    : await query<{ id: number }>(`delete from owner_alerts returning id`);
  if (rows.length) {
    const owners = await query<{ id: string }>(`select id from accounts where role = 'owner'`).catch(() => []);
    await Promise.allSettled(owners.map((owner) => publish(owner.id, 'owner_alerts_cleared', { cleared: rows.length })));
  }
  return rows.length;
}

export async function markOwnerAlertsRead(ids?: number[]): Promise<number> {
  const rows = Array.isArray(ids) && ids.length
    ? await query<{ id: number }>(
        `update owner_alerts set read_at = now()
          where read_at is null and id = any($1::bigint[])
          returning id`,
        [ids],
      )
    : await query<{ id: number }>(
        `update owner_alerts set read_at = now() where read_at is null returning id`,
      );
  if (rows.length) {
    const owners = await query<{ id: string }>(`select id from accounts where role = 'owner'`).catch(() => []);
    await Promise.allSettled(owners.map((owner) => publish(owner.id, 'owner_alert_count', { unread: 0 })));
  }
  return rows.length;
}
