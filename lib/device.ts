import { createHash } from 'node:crypto';
import { one, query } from './db';
import { raiseOwnerAlert } from './alerts';
import { HttpError } from './api';

export type DeviceInput = {
  id?: string;
  fingerprint?: string;
  platform?: string;
  timezone?: string;
  language?: string;
  screen?: string;
  touch?: boolean;
  memory?: number;
};

export type IpIntel = {
  ip: string;
  country: string | null;
  region: string | null;
  city: string | null;
  asn: string | null;
  org: string | null;
  proxy: boolean;
  hosting: boolean;
  vpn: boolean;
};

const clean = (value: unknown, max: number) =>
  typeof value === 'string' && value.trim() ? value.trim().slice(0, max) : null;

export function normalizeDevice(input?: DeviceInput | null) {
  const id = clean(input?.id, 80);
  const fingerprint = clean(input?.fingerprint, 500);
  return {
    id: id && /^[A-Za-z0-9_-]{8,80}$/.test(id) ? id : null,
    fingerprint: fingerprint ? createHash('sha256').update(fingerprint).digest('hex') : null,
    platform: clean(input?.platform, 80),
    timezone: clean(input?.timezone, 80),
    language: clean(input?.language, 40),
    screen: clean(input?.screen, 40),
    touch: Boolean(input?.touch),
    memory: Number.isFinite(Number(input?.memory)) ? Math.max(0, Math.min(128, Number(input?.memory))) : null,
  };
}

/**
 * Device identity fields attached to audit metadata. Every auth/security event
 * stores the UUID, fingerprint hash and client characteristics so logs never
 * fall back to "unknown device" for new events.
 */
export function auditDeviceFields(input?: DeviceInput | null) {
  const device = normalizeDevice(input);
  return {
    deviceId: device.id,
    deviceFingerprint: device.fingerprint,
    platform: device.platform,
    timezone: device.timezone,
    language: device.language,
    screen: device.screen,
    touch: device.touch,
    memory: device.memory,
  };
}

function isPublicIp(ip: string): boolean {
  if (!ip) return false;
  if (ip === '::1' || ip === '127.0.0.1' || ip.startsWith('::ffff:127.')) return false;
  if (/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|127\.|169\.254\.)/.test(ip)) return false;
  return true;
}

/** Best-effort IP intelligence; a provider failure must never block sign-in. */
export async function lookupIpIntel(ip: string, force = false): Promise<IpIntel | null> {
  if (!isPublicIp(ip) || process.env.IP_INTEL_ENABLED === 'false') return null;

  if (!force) {
    const cached = await one<any>(
      `select * from ip_intel where ip = $1 and checked_at > now() - interval '24 hours'`,
      [ip],
    ).catch(() => null);
    if (cached) {
      return {
        ip,
        country: cached.country ?? null,
        region: cached.region ?? null,
        city: cached.city ?? null,
        asn: cached.asn ?? null,
        org: cached.org ?? null,
        proxy: Boolean(cached.proxy),
        hosting: Boolean(cached.hosting),
        vpn: Boolean(cached.vpn),
      };
    }
  }

  let data: any = null;
  const timeout = Number(process.env.IP_INTEL_TIMEOUT_MS || '1200');
  // ip-api's free endpoint includes proxy/hosting flags, which is what makes
  // VPN enforcement possible without a paid key. Fall back to ipwho.is for
  // geo data if the first provider is rate-limited or unavailable.
  try {
    const response = await fetch(
      `http://ip-api.com/json/${encodeURIComponent(ip)}?fields=status,message,country,regionName,city,isp,org,as,proxy,hosting,mobile,query`,
      {
        signal: AbortSignal.timeout(timeout),
        cache: 'no-store',
        headers: { 'user-agent': 'Cashcade/1.0 fraud-check' },
      },
    );
    if (response.ok) {
      const candidate = await response.json();
      if (candidate?.status === 'success') data = candidate;
    }
  } catch {
    /* try the fallback below */
  }
  if (!data) {
    try {
      const response = await fetch(`https://ipwho.is/${encodeURIComponent(ip)}`, {
        signal: AbortSignal.timeout(timeout),
        cache: 'no-store',
      });
      if (response.ok) data = await response.json();
    } catch {
      /* offline/provider down — cache a neutral result below */
    }
  }

  const security = data?.security ?? {};
  const connection = data?.connection ?? {};
  const proxy = Boolean(data?.proxy ?? security.proxy);
  const hosting = Boolean(data?.hosting ?? security.hosting);
  // ipwho.is is geo-only. Do not cache a "not VPN" verdict from it, otherwise
  // one rate-limited ip-api call would disable VPN enforcement for 24 hours.
  const proxyKnown =
    typeof data?.proxy === 'boolean' ||
    typeof data?.hosting === 'boolean' ||
    typeof security?.proxy === 'boolean' ||
    typeof security?.vpn === 'boolean';
  const intel: IpIntel = {
    ip,
    country: clean(data?.country, 80),
    region: clean(data?.regionName ?? data?.region, 120),
    city: clean(data?.city, 120),
    asn: clean(data?.as ?? connection?.asn, 80),
    org: clean(data?.org ?? data?.isp ?? connection?.org ?? connection?.isp, 160),
    proxy,
    hosting,
    vpn: Boolean(proxy || hosting || security.vpn || security.proxy || security.tor),
  };

  if (proxyKnown) {
    await query(
      `insert into ip_intel (ip, country, region, city, asn, org, proxy, hosting, vpn, raw, checked_at)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, now())
       on conflict (ip) do update set
         country = excluded.country, region = excluded.region, city = excluded.city,
         asn = excluded.asn, org = excluded.org, proxy = excluded.proxy,
         hosting = excluded.hosting, vpn = excluded.vpn, raw = excluded.raw, checked_at = now()`,
      [ip, intel.country, intel.region, intel.city, intel.asn, intel.org, intel.proxy, intel.hosting, intel.vpn, JSON.stringify(data ?? {})],
    ).catch(() => undefined);
  }

  return intel;
}

/**
 * True when this account has signed in from this browser before. Uses the
 * persistent device profile, so signing out and back in is still recognised
 * instead of firing a false "new device" alert. Falls back to session rows for
 * devices recorded before profiles existed.
 */
export async function isKnownDevice(
  accountId: string,
  input?: DeviceInput | null,
  fallback?: { userAgent?: string | null; ip?: string | null },
): Promise<boolean> {
  const device = normalizeDevice(input);
  if (device.id || device.fingerprint) {
    const profile = await one(
      `select 1 from device_profiles
        where account_id = $1
          and (($2::text is not null and device_id = $2) or ($3::text is not null and fingerprint = $3))
        limit 1`,
      [accountId, device.id, device.fingerprint],
    ).catch(() => null);
    if (profile) return true;
    const session = await one(
      `select 1 from sessions
        where account_id = $1
          and (($2::text is not null and device_id = $2) or ($3::text is not null and fingerprint = $3))
        limit 1`,
      [accountId, device.id, device.fingerprint],
    ).catch(() => null);
    return Boolean(session);
  }
  if (!fallback?.userAgent || !fallback?.ip) return false;
  const row = await one(
    `select 1 from sessions
      where account_id = $1
        and coalesce(user_agent, '') = $2
        and coalesce(ip, '') = $3
      limit 1`,
    [accountId, fallback.userAgent.slice(0, 400), fallback.ip],
  ).catch(() => null);
  return Boolean(row);
}

export async function assertDeviceAllowed(input?: DeviceInput | null): Promise<void> {
  const device = normalizeDevice(input);
  if (!device.id && !device.fingerprint) return;
  const row = await one<{ expires_at: string | Date | null }>(
    `select expires_at from device_bans
      where (expires_at is null or expires_at > now())
        and (($1::text is not null and device_id = $1) or ($2::text is not null and fingerprint = $2))
      limit 1`,
    [device.id, device.fingerprint],
  );
  if (row) {
    throw new HttpError(
      403,
      'This device is blocked for offer-policy violations. Contact support if you believe this is a mistake.',
      'device_banned',
      // Shown on the blocked page as "lifts automatically on …" when temporary.
      { expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : null },
    );
  }
}

export async function assertSessionDeviceAllowed(
  accountId: string,
  sessionId?: string | null,
): Promise<void> {
  const session = await one<{ device_id: string | null; fingerprint: string | null }>(
    `select device_id, fingerprint from sessions
      where account_id = $1 and revoked_at is null
        and id = coalesce($2::uuid, (
          select id from sessions where account_id = $1 and revoked_at is null
           order by created_at desc limit 1
        ))
      limit 1`,
    [accountId, sessionId ?? null],
  );
  if (!session?.device_id) return;
  await assertDeviceAllowed({ id: session.device_id, fingerprint: session.fingerprint ?? undefined });
}

export async function assertNetworkAllowed(ip: string): Promise<void> {
  const intel = await lookupIpIntel(ip);
  if (!intel) return;
  const strict = process.env.BLOCK_VPN !== 'false';
  if (strict && intel.vpn) {
    throw new HttpError(
      403,
      'VPN, proxy and hosting networks are not allowed for earning offers. Disconnect the VPN and retry.',
      'vpn_blocked',
    );
  }
}

export async function recordDevice(
  accountId: string,
  input: DeviceInput | null | undefined,
  context: { ip: string; userAgent?: string | null; strict?: boolean; sessionId?: string | null },
) {
  const device = normalizeDevice(input);
  if (!device.id) return null;

  const intel = await lookupIpIntel(context.ip);
  const vpn = Boolean(intel?.vpn);
  const country = intel?.country ?? null;
  const risk = (vpn ? 40 : 0) + (intel?.hosting ? 15 : 0);

  await query(
    `insert into device_profiles
       (account_id, device_id, fingerprint, user_agent, platform, timezone, language, screen, touch, memory,
        ip, country, proxy, hosting, vpn, risk_score, last_seen_at)
     values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, now())
     on conflict (account_id, device_id) do update set
       fingerprint = coalesce(excluded.fingerprint, device_profiles.fingerprint),
       user_agent = excluded.user_agent, platform = excluded.platform,
       timezone = excluded.timezone, language = excluded.language,
       screen = excluded.screen, touch = excluded.touch, memory = excluded.memory,
       ip = excluded.ip, country = excluded.country, proxy = excluded.proxy,
       hosting = excluded.hosting, vpn = excluded.vpn,
       risk_score = greatest(device_profiles.risk_score, excluded.risk_score),
       last_seen_at = now()`,
    [
      accountId,
      device.id,
      device.fingerprint,
      context.userAgent?.slice(0, 400) ?? null,
      device.platform,
      device.timezone,
      device.language,
      device.screen,
      device.touch,
      device.memory,
      context.ip,
      country,
      intel?.proxy ?? false,
      intel?.hosting ?? false,
      vpn,
      risk,
    ],
  ).catch((error) => console.warn('[device] profile save failed', error));

  // Bind the device to the session that made this request. Stamping the
  // account's newest session instead meant a heartbeat from one browser
  // overwrote another browser's session, which broke per-device push targeting:
  // a sign-in approval was then addressed to the requesting device and silently
  // removed by the exclude filter, so the signed-in device never got the prompt.
  await query(
    `update sessions
        set device_id = $2, fingerprint = $3, ip_country = $4, vpn_suspected = $5
      where account_id = $1 and revoked_at is null
        and id = coalesce(
          $6::uuid,
          (select id from sessions
            where account_id = $1 and revoked_at is null and device_id = $2
            order by created_at desc limit 1),
          (select id from sessions
            where account_id = $1 and revoked_at is null and device_id is null
            order by created_at desc limit 1)
        )`,
    [accountId, device.id, device.fingerprint, country, vpn, context.sessionId ?? null],
  ).catch(() => undefined);

  if (vpn) {
    const actor = await one<{ username: string }>(
      `select username from accounts where id = $1`,
      [accountId],
    ).catch(() => null);
    await raiseOwnerAlert({
      kind: 'vpn',
      severity: 'warning',
      title: `VPN / proxy detected · ${country ?? 'unknown country'}`,
      body: `Account ${actor?.username ?? accountId.slice(0, 8)} used ${context.ip} through a VPN/proxy. ${strictBlocked() ? 'Earning is blocked by policy.' : 'Review if this becomes a pattern.'}`,
      url: '/dashboard/admin/reports',
      accountId,
      meta: {
        actor: actor?.username ?? null,
        actorId: accountId,
        action: 'vpn_detected',
        ip: context.ip,
        country,
        vpn: true,
        hosting: Boolean(intel?.hosting),
        proxy: Boolean(intel?.proxy),
        riskScore: risk,
      },
      dedupeKey: `vpn:${accountId}:${new Date().toISOString().slice(0, 10)}`,
    });
  }

  if (context.strict) await assertDeviceAllowed(input);
  return { device, intel, risk };
}

function strictBlocked() {
  return process.env.BLOCK_VPN !== 'false';
}

/** Called when an account is banned: remember every known device for evasion checks. */
export async function banAccountDevices(accountId: string, adminId: string, reason: string) {
  await query(
    `insert into device_bans (device_id, fingerprint, reason, created_by)
     select distinct device_id, max(fingerprint), $3, $2
       from device_profiles where account_id = $1
      group by device_id
     on conflict (device_id) do update set
       fingerprint = coalesce(excluded.fingerprint, device_bans.fingerprint),
       reason = excluded.reason, created_by = excluded.created_by`,
    [accountId, adminId, reason],
  ).catch((error) => console.warn('[device] ban save failed', error));
}

export async function unbanAccountDevices(accountId: string) {
  await query(
    `delete from device_bans
      where device_id in (select device_id from device_profiles where account_id = $1)`,
    [accountId],
  ).catch((error) => console.warn('[device] unban cleanup failed', error));
}
