import { randomToken, sha256 } from './crypto';
import { one, query, tx } from './db';
import { creditAccount } from './wallet';
import { notify } from './notify';
import { publish } from './realtime';
import { raiseOwnerAlert } from './alerts';
import { assertAccountActive, assertAccountIdActive } from './account-status';
import { formatCents } from './format';
import type { Offer } from './offers/catalog';

export const PWA_INSTALL_BONUS_CENTS = 50;

export type PwaPlatform = 'ios' | 'android' | 'desktop' | 'web';

export function appBaseUrl(): string {
  const configured = process.env.APP_URL?.replace(/\/$/, '');
  if (configured && !/^https?:\/\/(localhost|127\.|0\.0\.0\.0|\[::1\])/i.test(configured)) return configured;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.replace(/^https?:\/\//, '').replace(/\/$/, '')}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.replace(/^https?:\/\//, '').replace(/\/$/, '')}`;
  }
  return configured || 'http://localhost:3000';
}

/** HMAC secret for the signed in-app SDK; the postback secret is the fallback. */
export function appSdkSecret(): string | null {
  const secret = process.env.APP_SDK_SECRET || process.env.APP_POSTBACK_SECRET;
  return secret && secret.length >= 16 ? secret : null;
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
  const slug = encodeURIComponent(input.offer.slug.toLowerCase());
  const trackingQuery = `utm_source=cashcade&utm_medium=app_store&utm_campaign=${slug}`;
  return {
    sessionId: rows[0].id,
    token,
    trackingUrl: `${appBaseUrl()}/go/app/${slug}/${token}?${trackingQuery}`,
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

export type AppEventSource = 'client' | 'sdk' | 'postback' | 'store' | 'game';

// 'game' is Cashcade's own built-in arcade: the server issues the session and
// validates each level in order with real elapsed play time, so it is trusted
// evidence without any Apple SDK or partner postback.
export const TRUSTED_EVENT_SOURCES = ['sdk', 'postback', 'game'];
const TRUSTED_SOURCE_SET = new Set<string>(TRUSTED_EVENT_SOURCES);

/**
 * True when this deployment can receive signed install reports from an app SDK
 * or an attribution partner. When it is false, an offer would otherwise be
 * impossible to complete, so tracked return visits become the verification
 * signal instead.
 */
export function partnerVerificationConnected(): boolean {
  return Boolean(appSdkSecret() || process.env.APP_POSTBACK_SECRET);
}

/**
 * Return-visit verification: the tracked store click plus a confirmed return
 * after the settle window stand in for a partner report. It defaults to on only
 * when no signed integration exists, and APP_INSTALL_RETURN_VERIFICATION can
 * force it on (or off) per deployment.
 */
export function returnVerificationEnabled(): boolean {
  const flag = (process.env.APP_INSTALL_RETURN_VERIFICATION ?? '').trim().toLowerCase();
  if (['off', 'false', '0', 'no'].includes(flag)) return false;
  if (['on', 'true', '1', 'yes'].includes(flag)) return true;
  return !partnerVerificationConnected();
}

/**
 * Event sources that count as install evidence. Signed reports always count;
 * return-verified store events only count while return verification is on, so
 * enabling a partner later cannot silently accept weaker evidence.
 */
export function verificationSources(): string[] {
  return returnVerificationEnabled() ? [...TRUSTED_EVENT_SOURCES, 'store'] : TRUSTED_EVENT_SOURCES;
}

/**
 * Fallback evidence for deployments with no partner integration: the tracked
 * store click plus a confirmed return visit after the settle window are the
 * only signals available, so the required events are stamped with the 'store'
 * source. Existing browser-claimed rows are upgraded rather than duplicated.
 */
export async function recordReturnVerifiedEvents(input: {
  accountId: string;
  campaign: string;
  trackingId: string;
  events: string[];
  ip?: string | null;
}): Promise<void> {
  for (const event of input.events) {
    const updated = await query<{ id: string }>(
      `update app_events set source = 'store'
        where account_id = $1 and campaign = $2 and event = $3
          and coalesce(level, 0) = 0 and coalesce(tracking_id, '') = $4
        returning id`,
      [input.accountId, input.campaign, event, input.trackingId],
    );
    if (!updated.length) {
      await query(
        `insert into app_events (account_id, campaign, platform, event, tracking_id, source, meta)
         values ($1, $2, 'app', $3, $4, 'store', $5::jsonb)`,
        [
          input.accountId,
          input.campaign,
          event,
          input.trackingId,
          JSON.stringify({ ip: input.ip ?? null, verification: 'return' }),
        ],
      );
    }
    await publish(input.accountId, 'app_event', { campaign: input.campaign, event, level: null });
  }
}

export type AppEventInput = {
  accountId: string;
  campaign: string;
  event: string;
  level?: number | null;
  version?: string | null;
  trackingId?: string | null;
  ip?: string | null;
  /** Defaults to 'client'; only signed SDK and partner postback events pay. */
  source?: AppEventSource;
};

/**
 * Records one in-app event, deduped on the session + event + level. Shared by
 * the client ingest route, the signed SDK endpoint and partner postbacks so all
 * three write the same rows the offer checklist and verify gate read.
 */
export async function recordAppEvent(input: AppEventInput): Promise<{
  duplicate: boolean;
  source: AppEventSource;
}> {
  // Ingest is a credit path: no event may land for a banned/frozen account, even
  // when the caller only holds a previously issued install token.
  await assertAccountIdActive(input.accountId);
  const source: AppEventSource = input.source ?? 'client';

  const existing = await one<{ id: string; source: AppEventSource }>(
    `select id::text as id, source from app_events
      where account_id = $1 and campaign = $2 and event = $3
        and coalesce(level, 0) = coalesce($4, 0)
        and coalesce(tracking_id, '') = coalesce($5, '')
      limit 1`,
    [input.accountId, input.campaign, input.event, input.level ?? null, input.trackingId ?? null],
  );
  if (existing) {
    // A signed report upgrades a browser-claimed row instead of being swallowed
    // as a duplicate. That upgrade is what turns telemetry into payment proof.
    if (TRUSTED_SOURCE_SET.has(source) && !TRUSTED_SOURCE_SET.has(existing.source)) {
      await query(`update app_events set source = $2 where id = $1`, [existing.id, source]);
      await publish(input.accountId, 'app_event', {
        campaign: input.campaign,
        event: input.event,
        level: input.level ?? null,
      });
      return { duplicate: false, source };
    }
    return { duplicate: true, source: existing.source };
  }

  await query(
    `insert into app_events (account_id, campaign, platform, event, level, version, tracking_id, source, meta)
     values ($1, $2, 'app', $3, $4, $5, $6, $7, $8::jsonb)`,
    [
      input.accountId,
      input.campaign,
      input.event,
      input.level ?? null,
      input.version ?? null,
      input.trackingId ?? null,
      source,
      JSON.stringify({ ip: input.ip ?? null }),
    ],
  );
  await publish(input.accountId, 'app_event', {
    campaign: input.campaign,
    event: input.event,
    level: input.level ?? null,
  });
  return { duplicate: false, source };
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
  /** The browser fired `appinstalled`, a real install event. */
  installed?: boolean;
  userAgent?: string | null;
}) {
  const install = input.event === 'install';
  // A standalone window is only possible for an installed app; the browser's
  // `appinstalled` event is the other real install signal.
  const installed = input.standalone || input.installed === true;

  const outcome = await tx(async (client) => {
    const locked = await client.query(`select id, status, status_reason from accounts where id = $1 for update`, [
      input.accountId,
    ]);
    if (!locked.rows.length) return { awardedCents: 0, device: null };
    // The install bonus is real money: freeze/ban blocks the award transaction.
    assertAccountActive({ status: locked.rows[0].status, status_reason: locked.rows[0].status_reason });

    const existing = await client.query(
      `select * from pwa_devices where account_id = $1 and install_id = $2`,
      [input.accountId, input.installId],
    );
    const awarded = await client.query(
      `select 1 from pwa_devices where account_id = $1 and awarded_cents > 0 limit 1`,
      [input.accountId],
    );
    const shouldAward = installed && !awarded.rows.length && Number(existing.rows[0]?.awarded_cents ?? 0) === 0;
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
          installed ? new Date() : null,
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
          installed ? new Date() : null,
          install ? null : new Date(),
          new Date(),
          bonus,
          input.userAgent?.slice(0, 400) ?? null,
        ],
      );
      device = inserted.rows[0];
    }

    let balanceCents: number | null = null;
    if (bonus > 0) {
      balanceCents = await creditAccount(
        client,
        input.accountId,
        bonus,
        'bonus',
        'Installed the Cashcade app',
        'pwa-install',
        { installId: input.installId, platform: input.platform },
      );
    }

    return { awardedCents: bonus, device, balanceCents };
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
      meta: {
        actorId: input.accountId,
        action: 'pwa_install',
        platform: input.platform,
        awardedCents: outcome.awardedCents,
      },
      dedupeKey: `pwa-install:${input.accountId}`,
    });
    await publish(input.accountId, 'app_event', {
      campaign: 'cashcade-pwa',
      event: 'install',
      ...(outcome.balanceCents != null ? { balanceCents: outcome.balanceCents } : {}),
    });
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
