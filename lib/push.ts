import webpush from 'web-push';
import { createECDH, createHash } from 'node:crypto';
import { query } from './db';
import { nativePushConfigured, sendNativeToAccount } from './native-push';

export type PushAction = { action: string; title: string; icon?: string };

export type PushPayload = {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
  /** Receiver card image URL for browsers that render expandable notifications. */
  image?: string;
  requireInteraction?: boolean;
  actions?: PushAction[];
  notificationId?: string;
  /** Sign-in approval id, so notification actions can approve/deny directly. */
  approvalId?: string;
  kind?: string;
  renotify?: boolean;
  /** Absolute deep link; Safari 18.4+ opens it on tap without notificationclick. */
  navigate?: string;
  /** Unread count for the app-icon badge, so it stays right while closed. */
  badgeCount?: number;
  /** Test pushes must be visible even when the sending tab is focused. */
  forceShow?: boolean;
  /**
   * High-signal events (payouts, security, approvals) may draw a system
   * notification while the app is open in the background. Other pushes are
   * only drawn when the app is closed or hidden.
   */
  important?: boolean;
};

export type PushResult = {
  delivered: number;
  failed: number;
  /** Why nothing was attempted, so the UI can say something useful. */
  skipped?: 'unconfigured' | 'no_subscriptions' | 'filtered';
  /** Subscriptions that matched this notification before delivery. */
  targeted?: number;
};

type SubRow = {
  endpoint: string;
  p256dh: string;
  auth: string;
  device_id: string | null;
  user_agent: string | null;
};

export type PushTargeting = {
  /**
   * Only these devices, when known. A sign-in approval goes to the device that
   * is already signed in on the account, not to every device the account owns.
   */
  deviceIds?: string[];
  /** Never notify the device that is performing the action right now. */
  excludeDeviceId?: string | null;
  /**
   * Browser signature of the device performing the action. Only used for rows
   * saved before subscriptions carried a device id — without it those legacy
   * devices still received their own approval prompt.
   */
  excludeUserAgent?: string | null;
};

let vapidConfigured = false;
let keyPairState: 'ok' | 'mismatch' | 'invalid' | null = null;

function decodeBase64Url(value: string): Buffer {
  return Buffer.from(value.replace(/-/g, '+').replace(/_/g, '/'), 'base64');
}

function encodeBase64Url(buffer: Buffer): string {
  return buffer.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * The public key that belongs to VAPID_PRIVATE_KEY. Push services sign-check
 * this against the subscription's key, so a mismatch rejects every send with
 * 400/401/403 — the "[push] delivery failed 400" loop in the logs. Checking it
 * here turns that into one clear message instead of an unreadable wall.
 */
function derivedPublicKey(): string | null {
  const priv = (process.env.VAPID_PRIVATE_KEY ?? '').trim();
  if (!priv) return null;
  try {
    const ecdh = createECDH('prime256v1');
    ecdh.setPrivateKey(decodeBase64Url(priv));
    return encodeBase64Url(ecdh.getPublicKey());
  } catch {
    return null;
  }
}

/** A bare email is not a valid VAPID subject; Apple rejects the JWT for it. */
export function vapidSubject(): string {
  const raw = (process.env.VAPID_SUBJECT ?? '').trim();
  if (/^(mailto:[^@\s]+@[^@\s]+$|https:\/\/)/i.test(raw)) return raw;
  if (/^[^@:\s]+@[^@\s]+$/.test(raw)) return `mailto:${raw}`;
  return 'mailto:hello@cashcade.gg';
}

function keyPairStatus(): 'ok' | 'mismatch' | 'invalid' | 'unknown' {
  const pub = (process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? '').trim();
  const priv = (process.env.VAPID_PRIVATE_KEY ?? '').trim();
  if (!pub || !priv) return 'unknown';
  if (keyPairState) return keyPairState;
  const derived = derivedPublicKey();
  if (!derived) {
    keyPairState = 'invalid';
    return keyPairState;
  }
  keyPairState = derived === pub.replace(/=+$/, '') ? 'ok' : 'mismatch';
  return keyPairState;
}

export function pushConfigured(): boolean {
  if (!process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || !process.env.VAPID_PRIVATE_KEY) return false;
  // A key pair that does not match can never deliver; report it as unconfigured
  // so the UI does not promise notifications the browser will reject.
  const state = keyPairStatus();
  return state !== 'mismatch' && state !== 'invalid';
}

/** Exposed by /api/health so a bad deployment is visible without reading logs. */
export function pushDiagnostics() {
  return {
    configured: pushConfigured(),
    keyPair: keyPairStatus(),
    // Deliberately a boolean: /api/health is public and must not print the
    // support address configured in VAPID_SUBJECT.
    subjectValid: /^(mailto:\S+@\S+|https:\/\/\S+)$/i.test((process.env.VAPID_SUBJECT ?? '').trim()),
  };
}

function ensureVapid(): boolean {
  if (!pushConfigured()) {
    if (keyPairStatus() === 'mismatch') {
      console.error(
        '[push] VAPID key pair mismatch: VAPID_PRIVATE_KEY does not match NEXT_PUBLIC_VAPID_PUBLIC_KEY. Every send would be rejected. Run `npm run vapid` and set BOTH values (the public one must be present at build time), then redeploy.',
      );
    } else if (keyPairStatus() === 'invalid') {
      console.error('[push] VAPID_PRIVATE_KEY is not a valid P-256 private key; delivery disabled.');
    }
    return false;
  }
  if (!vapidConfigured) {
    try {
      webpush.setVapidDetails(
        vapidSubject(),
        process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
        process.env.VAPID_PRIVATE_KEY!,
      );
      vapidConfigured = true;
    } catch (error) {
      // A malformed or mismatched key pair must never throw inside a login or
      // a cashout: push is an extra channel, not a reason to fail the request.
      console.error('[push] VAPID configuration is invalid; delivery disabled', error);
      return false;
    }
  }
  return true;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function hourInTimezone(timeZone: string): number {
  try {
    const formatted = new Intl.DateTimeFormat('en-US', {
      hour: 'numeric',
      hour12: false,
      timeZone: timeZone || 'UTC',
    }).format(new Date());
    const hour = Number(formatted.replace(/[^0-9]/g, ''));
    return Number.isFinite(hour) ? hour % 24 : new Date().getUTCHours();
  } catch {
    return new Date().getUTCHours();
  }
}

export function withinQuietHours(prefs: {
  quiet_hours_enabled: boolean;
  quiet_hours_start: number;
  quiet_hours_end: number;
  timezone: string;
}): boolean {
  if (!prefs.quiet_hours_enabled) return false;
  const start = Number(prefs.quiet_hours_start);
  const end = Number(prefs.quiet_hours_end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || start === end) return false;
  const hour = hourInTimezone(prefs.timezone);
  return start < end ? hour >= start && hour < end : hour >= start || hour < end;
}

/**
 * The Notifications API accepts at most two actions, and rejects the whole
 * notification if one entry is malformed. Normalise once, server-side, so a
 * bad action can never cost the push its buttons (or the notification itself).
 */
function defaultOpenTitle(kind: string | undefined): string {
  switch (kind) {
    case 'cashout':
      return 'View receipt';
    case 'login':
    case 'security':
      return 'Review';
    case 'offer':
      return 'View credit';
    case 'support':
      return 'Reply';
    case 'bonus':
      return 'View bonus';
    case 'marketing':
      return 'Open offer';
    default:
      return 'Open';
  }
}

function normalizeActions(payload: PushPayload): PushAction[] {
  const out: PushAction[] = [];
  const fallbackIcon = absoluteUrl(payload.icon ?? '/icons/icon-192.png');
  const add = (rawAction: unknown, rawTitle: unknown, rawIcon?: unknown, first = false) => {
    const action = String(rawAction ?? '').replace(/[^a-z_]/gi, '').slice(0, 24);
    const title = String(rawTitle ?? '').trim().slice(0, 40);
    if (!action || !title || out.some((item) => item.action === action)) return;
    const icon = absoluteUrl(typeof rawIcon === 'string' ? rawIcon : undefined) ?? fallbackIcon;
    const entry: PushAction = icon ? { action, title, icon } : { action, title };
    if (first) out.unshift(entry);
    else out.push(entry);
  };

  // A sign-in approval without Approve/Deny would be a dead end on Android.
  if (payload.approvalId) {
    add('approve', '✓ Approve');
    add('deny', '✕ Deny');
  }
  for (const item of payload.actions ?? []) add(item?.action, item?.title, item?.icon);

  // Every other push gets two real actions: a deep-link action first and a
  // second action that marks the row read (or dismisses a push with no row).
  // Android shows both on long-press; without them a notification was only a
  // title and body with nothing to tap.
  if (!payload.approvalId && !out.some((item) => item.action === 'open')) {
    add('open', defaultOpenTitle(payload.kind), undefined, true);
  }
  if (!payload.approvalId && out.length < 2) {
    if (payload.notificationId) {
      add('mark_read', payload.kind === 'login' ? 'That was me' : 'Got it');
    } else {
      add('dismiss', 'Dismiss');
    }
  }
  return out.slice(0, 2);
}

function endpointHash(endpoint: string): string {
  return createHash('sha256').update(endpoint).digest('hex').slice(0, 16);
}

async function logDelivery(
  accountId: string,
  endpoint: string,
  payload: PushPayload,
  status: 'delivered' | 'failed' | 'expired',
  statusCode?: number,
  error?: string,
) {
  try {
    await query(
      `insert into push_deliveries (account_id, endpoint_hash, title, body, url, status, status_code, error)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        accountId,
        endpointHash(endpoint),
        payload.title.slice(0, 120),
        payload.body.slice(0, 300),
        payload.url ?? null,
        status,
        statusCode ?? null,
        error ? error.slice(0, 300) : null,
      ],
    );
  } catch {
    /* analytics must never break delivery */
  }
}

async function deliver(sub: SubRow, body: string, payload: PushPayload, priority: 'normal' | 'high') {
  const options = {
    TTL: 60 * 60 * 48,
    urgency: priority,
    headers: {
      Urgency: priority,
      ...(payload.tag && /^[A-Za-z0-9_-]{1,32}$/.test(payload.tag) ? { Topic: payload.tag } : {}),
    },
  };

  try {
    await webpush.sendNotification(
      { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
      body,
      options,
    );
    return { ok: true as const };
  } catch (error: any) {
    const status = Number(error?.statusCode ?? 0);
    if (status === 404 || status === 410) {
      return { ok: false as const, status, expired: true, message: 'subscription expired' };
    }
    // Retry transient failures once; push services rate-limit and blip.
    if (!status || status >= 500 || status === 429) {
      await sleep(400);
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          body,
          options,
        );
        return { ok: true as const };
      } catch (retryError: any) {
        const retryStatus = Number(retryError?.statusCode ?? 0);
        return {
          ok: false as const,
          status: retryStatus,
          expired: retryStatus === 404 || retryStatus === 410,
          message: String(retryError?.body ?? retryError?.message ?? 'delivery failed'),
        };
      }
    }
    return {
      ok: false as const,
      status,
      expired: false,
      message: String(error?.body ?? error?.message ?? 'delivery failed'),
    };
  }
}

/**
 * iOS rejects relative image URLs and needs an absolute navigation URL, so every
 * URL that reaches a notification is resolved against APP_URL. When APP_URL is
 * missing we omit the field rather than send something the device will reject.
 */
function absoluteUrl(path: string | undefined): string | undefined {
  if (!path) return undefined;
  if (/^https?:\/\//i.test(path)) return path;
  const configured = process.env.APP_URL || process.env.NEXT_PUBLIC_APP_URL;
  if (!configured) return undefined;
  try {
    return new URL(path, new URL(configured).origin).href;
  } catch {
    return undefined;
  }
}

function pushCategory(payload: PushPayload): string {
  if (payload.approvalId) return 'security';
  const kind = (payload.kind ?? '').toLowerCase();
  if (/login|security|alert/.test(kind)) return 'security';
  if (/cashout|payout|withdraw/.test(kind)) return 'payout';
  if (/offer/.test(kind)) return 'offer';
  if (/support|ticket/.test(kind)) return 'support';
  if (/bonus|quest|reward|streak/.test(kind)) return 'quest';
  if (/staff|owner|admin|fraud/.test(kind)) return 'staff';
  return 'default';
}

/**
 * Deliver to every channel for the account: native iOS app tokens (APNs) and
 * browser web-push subscriptions (VAPID). Either channel can be configured
 * alone; the result adds both together.
 */
export async function sendPushToAccount(
  accountId: string,
  payload: PushPayload,
  options: { priority?: 'normal' | 'high'; skipLog?: boolean } & PushTargeting = {},
): Promise<PushResult> {
  const results: PushResult[] = [];
  if (nativePushConfigured()) {
    try {
      const native = await sendNativeToAccount(accountId, payload, options);
      if (native.delivered || native.failed) results.push(native);
      else if (native.skipped) results.push({ delivered: 0, failed: 0, skipped: native.skipped });
    } catch (error) {
      console.warn('[apns] native delivery failed', error);
    }
  }
  if (ensureVapid()) {
    results.push(await sendWebPushToAccount(accountId, payload, options));
  }
  if (!results.length) return { delivered: 0, failed: 0, skipped: 'unconfigured' };
  const delivered = results.reduce((sum, item) => sum + item.delivered, 0);
  const failed = results.reduce((sum, item) => sum + item.failed, 0);
  const targeted = results.reduce((sum, item) => sum + (item.targeted ?? 0), 0);
  if (!delivered && !failed) {
    return {
      delivered: 0,
      failed: 0,
      skipped: results.find((item) => item.skipped)?.skipped ?? 'no_subscriptions',
    };
  }
  return targeted ? { delivered, failed, targeted } : { delivered, failed };
}

async function sendWebPushToAccount(
  accountId: string,
  payload: PushPayload,
  options: { priority?: 'normal' | 'high'; skipLog?: boolean } & PushTargeting = {},
): Promise<PushResult> {
  if (!ensureVapid()) return { delivered: 0, failed: 0, skipped: 'unconfigured' };

  let subs: SubRow[] = [];
  try {
    subs = await query<SubRow>(
      `select endpoint, p256dh, auth, device_id, user_agent from push_subscriptions where account_id = $1`,
      [accountId],
    );
  } catch (error) {
    console.warn('[push] subscription lookup failed', error);
    return { delivered: 0, failed: 0, skipped: 'no_subscriptions' };
  }
  if (!subs.length) return { delivered: 0, failed: 0, skipped: 'no_subscriptions' };

  // Targeting: the browser that is signing in must never receive its own
  // approval prompt (that is the bug this guards against), and when we know
  // which devices hold the approver session, only those are notified.
  const exclude = options.excludeDeviceId ?? null;
  const excludeUA = options.excludeUserAgent ?? null;
  const allow = (options.deviceIds ?? []).filter(Boolean);
  let targets = subs.filter((sub) => {
    if (exclude && sub.device_id === exclude) return false;
    if (!sub.device_id && excludeUA && (sub.user_agent ?? '') === excludeUA) return false;
    return true;
  });
  if (allow.length) {
    const matched = targets.filter((sub) => sub.device_id && allow.includes(sub.device_id));
    // Fall back only to subscriptions saved before device ids existed. Falling
    // back to *every* subscription sent an approval prompt to the account's
    // other devices — a phone on mobile data, a work laptop — none of which
    // were part of the sign-in. A device we can positively identify as a
    // non-approver is never a target.
    targets = matched.length ? matched : targets.filter((sub) => !sub.device_id);
  }
  if (!targets.length) {
    console.warn('[push] every subscription was filtered out for this notification');
    return { delivered: 0, failed: 0, skipped: 'filtered' };
  }

  const target = payload.url ?? '/dashboard';
  const kind = payload.kind ?? 'system';
  const category = pushCategory(payload);
  const iconPath = payload.icon && /\.(png|jpe?g|webp)$/i.test(payload.icon)
    ? payload.icon
    : `/api/brand/icon?size=192&variant=${category}`;
  const badgePath = payload.badge && /\.(png|jpe?g|webp)$/i.test(payload.badge)
    ? payload.badge
    : '/api/brand/icon?size=72&variant=badge';
  const imagePath =
    payload.image ??
    `/api/push/card-image?kind=${encodeURIComponent(kind)}${payload.title ? `&title=${encodeURIComponent(payload.title.slice(0, 80))}` : ''}`;
  const modalUrl = payload.approvalId
    ? absoluteUrl(`/dashboard/security?notifModal=security_approval&requestId=${encodeURIComponent(payload.approvalId)}`)
    : undefined;
  const header = {
    title: payload.title,
    url: target,
    navigate: modalUrl ?? payload.navigate ?? absoluteUrl(target),
    modalUrl,
    tag: payload.tag,
    icon: absoluteUrl(iconPath),
    badge: absoluteUrl(badgePath),
    image: absoluteUrl(imagePath),
    requireInteraction: payload.requireInteraction ?? options.priority === 'high',
    // Chrome throws when renotify is set without a tag, which used to drop the
    // whole notification and its buttons.
    renotify: Boolean(payload.renotify && payload.tag),
    actions: normalizeActions(payload),
    notificationId: payload.notificationId,
    approvalId: payload.approvalId,
    // Always present: the service worker uses `kind` to tell app pushes from
    // the ad worker's payloads, which must not be rendered by our handler.
    kind,
    badgeCount: payload.badgeCount,
    forceShow: Boolean(payload.forceShow),
    important:
      payload.important ??
      Boolean(
        payload.requireInteraction ||
          options.priority === 'high' ||
          kind === 'login' ||
          kind === 'cashout' ||
          kind === 'security',
      ),
    timestamp: Date.now(),
  };
  const appleBodySuffix = payload.approvalId
    ? ' — Tap to Approve or Deny sign-in'
    : kind === 'cashout'
      ? ' — Tap to view receipt'
      : kind === 'support'
        ? ' — Tap to reply'
        : kind === 'offer'
          ? ' — Tap to view credit'
          : kind === 'security' || kind === 'login'
            ? ' — Tap to review'
            : ' — Tap to open';

  let delivered = 0;
  let failed = 0;

  await Promise.allSettled(
    targets.map(async (sub) => {
      // Apple lock-screen previews drop native action buttons. Append a short
      // action hint to the visible body so tapping still makes the next step
      // obvious, while Chrome/Edge/Android keep their native buttons.
      const appleEndpoint = /\.push\.apple\.com/i.test(sub.endpoint);
      const body = JSON.stringify({
        ...header,
        body: appleEndpoint && !/tap to/i.test(payload.body)
          ? `${payload.body.slice(0, 150)}${appleBodySuffix}`
          : payload.body,
      });
      const result = await deliver(sub, body, payload, options.priority ?? 'normal');
      if (result.ok) {
        delivered += 1;
        await query(`update push_subscriptions set last_used_at = now() where endpoint = $1`, [sub.endpoint]);
        if (!options.skipLog) await logDelivery(accountId, sub.endpoint, payload, 'delivered');
      } else {
        failed += 1;
        if (result.expired) {
          await query(`delete from push_subscriptions where endpoint = $1`, [sub.endpoint]).catch(() => undefined);
          if (!options.skipLog) await logDelivery(accountId, sub.endpoint, payload, 'expired', result.status);
        } else {
          // Any 4xx except "timeout" and "rate limited" means this exact
          // subscription cannot be delivered to: the keys are rejected, the
          // endpoint is gone, or the subscription was created with a different
          // VAPID key. Keeping it only reproduced the same "delivery failed
          // 400" line on every login, forever. Retire it; syncPushSubscription
          // re-registers the next time that browser loads the site.
          const unusable =
            result.status >= 400 && result.status < 500 && result.status !== 408 && result.status !== 429;
          if (unusable) {
            await query(`delete from push_subscriptions where endpoint = $1`, [sub.endpoint]).catch(() => undefined);
            if (!options.skipLog) {
              await logDelivery(accountId, sub.endpoint, payload, 'expired', result.status, result.message);
            }
            console.warn(
              `[push] dropped unusable subscription (${result.status || 'no status'}): ${String(result.message ?? '').slice(0, 200)}`,
            );
            return;
          }
          if (!options.skipLog) {
            await logDelivery(accountId, sub.endpoint, payload, 'failed', result.status, result.message);
          }
          // Include the provider host: a 400 from fcm.googleapis.com and one
          // from web.push.apple.com mean different things, and the bare status
          // gave no way to tell them apart in the Vercel log.
          let host = 'unknown';
          try {
            host = new URL(sub.endpoint).host;
          } catch {
            /* endpoint malformed */
          }
          console.warn(
            `[push] delivery failed ${result.status || ''} via ${host} ${String(result.message ?? '').slice(0, 300)}`.trim(),
          );
        }
      }
    }),
  );

  return { delivered, failed, targeted: targets.length };
}

export async function sendPushToAll(payload: PushPayload): Promise<PushResult> {
  if (!ensureVapid()) return { delivered: 0, failed: 0 };
  const rows = await query<{ account_id: string }>(`select distinct account_id from push_subscriptions`);
  let delivered = 0;
  let failed = 0;
  for (const row of rows) {
    const result = await sendPushToAccount(row.account_id, payload, { skipLog: true });
    delivered += result.delivered;
    failed += result.failed;
  }
  return { delivered, failed };
}

export async function recentDeliveries(accountId: string, limit = 40) {
  const rows = await query<any>(
    `select id::float8 as id, endpoint_hash, title, body, url, status, status_code, error, created_at
       from push_deliveries where account_id = $1 order by created_at desc limit $2`,
    [accountId, limit],
  );
  return rows.map((row) => ({
    id: Number(row.id),
    endpointHash: row.endpoint_hash as string,
    title: row.title as string,
    body: row.body as string,
    url: row.url as string | null,
    status: row.status as string,
    statusCode: row.status_code as number | null,
    error: row.error as string | null,
    createdAt: new Date(row.created_at).toISOString(),
  }));
}

export async function deliveryStats(accountId: string) {
  const row = await query<{ delivered: number; failed: number; devices: number }>(
    `select
       count(*) filter (where status = 'delivered')::float8 as delivered,
       count(*) filter (where status <> 'delivered')::float8 as failed,
       (select count(*) from push_subscriptions where account_id = $1)::float8 as devices
     from push_deliveries where account_id = $1 and created_at > now() - interval '30 days'`,
    [accountId],
  );
  return {
    delivered: Number(row[0]?.delivered ?? 0),
    failed: Number(row[0]?.failed ?? 0),
    devices: Number(row[0]?.devices ?? 0),
  };
}
