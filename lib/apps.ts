import { randomToken, sha256 } from './crypto';
import { one, query, tx } from './db';
import { creditAccount } from './wallet';
import { notify } from './notify';
import { publish } from './realtime';
import { raiseOwnerAlert } from './alerts';
import { formatCents } from './format';
import type { Offer } from './offers/catalog';

export const PWA_INSTALL_BONUS_CENTS = 50;

export type PwaPlatform = 'ios' | 'android' | 'desktop' | 'web';

export function appBaseUrl(): string {
  return (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
}

export async function createAppInstallSession(input: {
  accountId: string;
  offer: Offer;
  ip?: string | null;
  userAgent?: string | null;
}) {
  if (!input.offer.storeUrl) throw new Error('Offer has no App Store URL.');
  const token = randomToken(24);
  const rows = await query<{ id: string }>(
    `insert into app_install_sessions (account_id, offer_id, token_hash, store_url, ip, user_agent)
     values ($1, $2, $3, $4, $5, $6)
     returning id`,
    [
      input.accountId,
      input.offer.slug,
      sha256(token),
      input.offer.storeUrl,
      input.ip ?? null,
      input.userAgent?.slice(0, 400) ?? null,
    ],
  );
  return {
    sessionId: rows[0].id,
    token,
    trackingUrl: `${appBaseUrl()}/go/app/${token}`,
    verifySeconds: Math.max(10, input.offer.verifySeconds ?? 30),
  };
}

/** Marks the first time a tracked App Store redirect is actually opened. */
export async function markAppStoreClick(token: string) {
  const rows = await query<any>(
    `update app_install_sessions
        set clicked_at = coalesce(clicked_at, now()),
            status = case when status = 'started' then 'clicked' else status end
      where token_hash = $1
      returning *`,
    [sha256(token)],
  );
  return rows[0] ?? null;
}

export async function getAppSessionByToken(token: string) {
  return one<any>(`select * from app_install_sessions where token_hash = $1`, [sha256(token)]);
}

export async function getAppSessionForAccount(accountId: string, offerId: string, token: string) {
  return one<any>(
    `select * from app_install_sessions
      where token_hash = $1 and account_id = $2 and offer_id = $3`,
    [sha256(token), accountId, offerId],
  );
}

export async function markAppSessionVerified(
  sessionId: string,
  source: 'return' | 'partner' = 'return',
  meta: Record<string, unknown> = {},
) {
  const rows = await query<{ verified_at: string }>(
    `update app_install_sessions
        set status = 'verified',
            verified_at = coalesce(verified_at, now()),
            meta = meta || $2::jsonb
      where id = $1 and verified_at is null
      returning verified_at`,
    [sessionId, JSON.stringify({ ...meta, verification: source })],
  );
  return rows[0]?.verified_at ?? null;
}

export function publicAppSession(row: any) {
  if (!row) return null;
  return {
    status: row.status as string,
    clickedAt: row.clicked_at ? new Date(row.clicked_at).toISOString() : null,
    verifiedAt: row.verified_at ? new Date(row.verified_at).toISOString() : null,
    startedAt: new Date(row.started_at).toISOString(),
  };
}

/**
 * Records an install or open of the installed PWA. One install bonus per
 * account; extra devices are still recorded for tracking. `standalone` must be
 * true for an install to count, which only happens when launched from the home
 * screen / installed app window.
 */
export async function recordPwaEvent(input: {
  accountId: string;
  installId: string;
  platform: PwaPlatform;
  event: 'install' | 'open';
  standalone: boolean;
  userAgent?: string | null;
}) {
  const install = input.event === 'install';

  const outcome = await tx(async (client) => {
    const locked = await client.query(`select id from accounts where id = $1 for update`, [input.accountId]);
    if (!locked.rows.length) return { awardedCents: 0, device: null };

    const existing = await client.query(
      `select * from pwa_devices where account_id = $1 and install_id = $2`,
      [input.accountId, input.installId],
    );
    const awarded = await client.query(
      `select 1 from pwa_devices where account_id = $1 and awarded_cents > 0 limit 1`,
      [input.accountId],
    );
    const shouldAward = install && !awarded.rows.length && Number(existing.rows[0]?.awarded_cents ?? 0) === 0;
    const bonus = shouldAward ? PWA_INSTALL_BONUS_CENTS : 0;

    let device: any;
    if (existing.rows[0]) {
      const updated = await client.query(
        `update pwa_devices
            set platform = $2,
                installed_at = coalesce(installed_at, $3),
                first_open_at = coalesce(first_open_at, $4),
                last_open_at = coalesce($5, last_open_at),
                awarded_cents = awarded_cents + $6,
                user_agent = coalesce($7, user_agent)
          where id = $1
          returning *`,
        [
          existing.rows[0].id,
          input.platform,
          install ? new Date() : null,
          install ? null : new Date(),
          install ? null : new Date(),
          bonus,
          input.userAgent?.slice(0, 400) ?? null,
        ],
      );
      device = updated.rows[0];
    } else {
      const inserted = await client.query(
        `insert into pwa_devices (account_id, install_id, platform, installed_at, first_open_at, last_open_at, awarded_cents, user_agent)
         values ($1, $2, $3, $4, $5, $6, $7, $8)
         returning *`,
        [
          input.accountId,
          input.installId,
          input.platform,
          install ? new Date() : null,
          install ? null : new Date(),
          new Date(),
          bonus,
          input.userAgent?.slice(0, 400) ?? null,
        ],
      );
      device = inserted.rows[0];
    }

    if (bonus > 0) {
      await creditAccount(
        client,
        input.accountId,
        bonus,
        'bonus',
        'Installed the Cashcade app',
        'pwa-install',
        { installId: input.installId, platform: input.platform },
      );
    }

    return { awardedCents: bonus, device };
  });

  if (outcome.awardedCents > 0) {
    await notify({
      accountId: input.accountId,
      type: 'bonus',
      title: 'Install bonus unlocked',
      body: `+${formatCents(outcome.awardedCents)} for installing Cashcade. Open the app any time — we track opens too.`,
      url: '/dashboard/apps',
      dedupeKey: 'pwa-install-bonus',
      toastKey: 'pwa-install-bonus',
    });
    await raiseOwnerAlert({
      kind: 'app_install',
      severity: 'success',
      title: 'PWA installed',
      body: `${formatCents(outcome.awardedCents)} install bonus paid · ${input.platform}`,
      url: '/dashboard/admin/users',
      accountId: input.accountId,
      dedupeKey: `pwa-install:${input.accountId}`,
    });
    await publish(input.accountId, 'app_event', { campaign: 'cashcade-pwa', event: 'install' });
  }

  return {
    awardedCents: outcome.awardedCents,
    alreadyAwarded: outcome.awardedCents === 0,
    device: outcome.device
      ? {
          installId: outcome.device.install_id,
          platform: outcome.device.platform,
          installedAt: outcome.device.installed_at ? new Date(outcome.device.installed_at).toISOString() : null,
          firstOpenAt: outcome.device.first_open_at ? new Date(outcome.device.first_open_at).toISOString() : null,
          lastOpenAt: outcome.device.last_open_at ? new Date(outcome.device.last_open_at).toISOString() : null,
        }
      : null,
  };
}

export async function listPwaDevices(accountId: string) {
  const rows = await query<any>(
    `select install_id, platform, installed_at, first_open_at, last_open_at, awarded_cents
       from pwa_devices
      where account_id = $1
      order by coalesce(last_open_at, installed_at) desc
      limit 10`,
    [accountId],
  );
  return rows.map((row) => ({
    installId: row.install_id as string,
    platform: row.platform as string,
    installedAt: row.installed_at ? new Date(row.installed_at).toISOString() : null,
    firstOpenAt: row.first_open_at ? new Date(row.first_open_at).toISOString() : null,
    lastOpenAt: row.last_open_at ? new Date(row.last_open_at).toISOString() : null,
    awardedCents: Number(row.awarded_cents ?? 0),
  }));
}
