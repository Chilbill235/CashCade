import { handler, ok, HttpError } from '@/lib/api';
import { requireModerator } from '@/lib/auth';
import { one, query } from '@/lib/db';
import type { AdminUserDetail } from '@/lib/admin';

export const dynamic = 'force-dynamic';

const iso = (value: unknown) => (value ? new Date(value as string).toISOString() : null);

export async function GET(_req: Request, context: { params: Promise<{ id: string }> }) {
  return handler(async () => {
    await requireModerator();
    const { id } = await context.params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      throw new HttpError(400, 'Enter a valid user id.', 'bad_user_id');
    }

    const row = await one<any>(
      `select a.id, a.email, a.username, a.role,
              case when a.status <> 'active' and a.status_until is not null and a.status_until <= now()
                   then 'active' else a.status end as status,
              case when a.status <> 'active' and a.status_until is not null and a.status_until <= now()
                   then null else a.status_reason end as status_reason,
              case when a.status <> 'active' and a.status_until is not null and a.status_until <= now()
                   then null else a.status_until end as status_until,
              a.balance_cents::float8 as balance_cents,
              a.lifetime_earned_cents::float8 as lifetime_earned_cents,
              a.total_cashed_out_cents::float8 as total_cashed_out_cents,
              a.cashout_count, a.risk_score, a.xp, a.created_at, a.last_login_at,
              coalesce((to_jsonb(a)->>'hold_offers')::boolean, false) as hold_offers,
              coalesce((to_jsonb(a)->>'warning_count')::int, 0) as warning_count,
              a.referral_code, a.country,
              (select count(*) from offer_progress p
                where p.account_id = a.id and p.status = 'completed')::int as offers_completed,
              (select count(*) from sessions s
                where s.account_id = a.id and s.revoked_at is null and s.expires_at > now())::int as sessions,
              (select s.ip from sessions s
                where s.account_id = a.id order by s.last_seen_at desc limit 1) as last_ip,
              (select count(*) from device_profiles d where d.account_id = a.id)::int as devices,
              d.device_id, d.fingerprint, d.country as device_country, d.vpn as device_vpn,
              a.totp_enabled, a.phone_verified, a.phone_number
         from accounts a
         left join lateral (
           select device_id, fingerprint, country, vpn
             from device_profiles where account_id = a.id
            order by last_seen_at desc limit 1
         ) d on true
        where a.id = $1`,
      [id],
    );
    if (!row) throw new HttpError(404, 'Account not found.', 'not_found');

    const [withdrawals, offers, ipRows, historyRows] = await Promise.all([
      query<any>(
        `select id, amount_cents::float8 as amount_cents, currency, network, status, tx_hash, created_at, completed_at
           from withdrawals where account_id = $1 order by created_at desc limit 12`,
        [id],
      ).catch(() => []),
      query<any>(
        `select offer_id, status, source, payout_cents::float8 as payout_cents, started_at, completed_at
           from offer_progress where account_id = $1 order by started_at desc limit 15`,
        [id],
      ).catch(() => []),
      query<any>(
        `select ip, count(distinct account_id)::int as accounts, max(last_seen) as last_seen,
                exists (select 1 from ip_bans b where b.ip = t.ip and (b.expires_at is null or b.expires_at > now())) as banned
           from (
             select ip, account_id, last_seen_at as last_seen from sessions where account_id = $1 and ip is not null and ip <> ''
             union all
             select ip, account_id, last_seen_at from device_profiles where account_id = $1 and ip is not null and ip <> ''
             union all
             select ip, account_id, created_at from offer_events where account_id = $1 and ip is not null and ip <> ''
           ) t
          group by ip
          order by last_seen desc
          limit 12`,
        [id],
      ).catch(() => []),
      query<any>(
        `select m.id, m.action, m.reason, m.created_at, m.meta,
                admin.username as admin, admin.role as admin_role
           from mod_actions m
           left join accounts admin on admin.id = m.admin_id
          where m.target_account_id = $1
          order by m.created_at desc
          limit 5`,
        [id],
      ).catch(() => []),
    ]);

    const detail: AdminUserDetail = {
      user: {
        id: row.id,
        email: row.email,
        username: row.username,
        role: row.role,
        status: row.status,
        statusReason: row.status_reason ?? null,
        statusUntil: iso(row.status_until),
        balanceCents: Number(row.balance_cents ?? 0),
        lifetimeEarnedCents: Number(row.lifetime_earned_cents ?? 0),
        totalCashedOutCents: Number(row.total_cashed_out_cents ?? 0),
        cashoutCount: Number(row.cashout_count ?? 0),
        xp: Number(row.xp ?? 0),
        createdAt: iso(row.created_at) ?? new Date().toISOString(),
        lastLoginAt: iso(row.last_login_at),
        offersCompleted: Number(row.offers_completed ?? 0),
        sessions: Number(row.sessions ?? 0),
        lastIp: row.last_ip ?? null,
        devices: Number(row.devices ?? 0),
        deviceId: row.device_id ?? null,
        fingerprint: row.fingerprint ?? null,
        deviceCountry: row.device_country ?? null,
        vpnSuspected: Boolean(row.device_vpn),
        riskScore: Number(row.risk_score ?? 0),
        holdOffers: Boolean(row.hold_offers),
        warningCount: Number(row.warning_count ?? 0),
        totpEnabled: Boolean(row.totp_enabled),
        phoneVerified: Boolean(row.phone_verified),
        phoneNumber: row.phone_number ?? null,
        referralCode: row.referral_code ?? '',
        country: row.country ?? null,
      },
      withdrawals: withdrawals.map((w) => ({
        id: w.id,
        amountCents: Number(w.amount_cents ?? 0),
        currency: String(w.currency ?? ''),
        network: String(w.network ?? ''),
        status: String(w.status ?? ''),
        txHash: w.tx_hash ?? null,
        createdAt: iso(w.created_at) ?? new Date().toISOString(),
        completedAt: iso(w.completed_at),
      })),
      offers: offers.map((o) => ({
        offerId: String(o.offer_id),
        status: String(o.status ?? ''),
        source: String(o.source ?? 'web'),
        payoutCents: Number(o.payout_cents ?? 0),
        startedAt: iso(o.started_at) ?? new Date().toISOString(),
        completedAt: iso(o.completed_at),
      })),
      knownIps: ipRows.map((ip) => ({
        ip: String(ip.ip),
        accounts: Number(ip.accounts ?? 0),
        banned: Boolean(ip.banned),
        lastSeen: iso(ip.last_seen) ?? new Date().toISOString(),
      })),
      modHistory: historyRows.map((entry) => ({
        id: Number(entry.id),
        action: String(entry.action ?? ''),
        reason: entry.reason ?? null,
        createdAt: iso(entry.created_at) ?? new Date().toISOString(),
        admin: entry.admin ?? null,
        adminRole: entry.admin_role ?? null,
        meta: (entry.meta ?? {}) as Record<string, unknown>,
      })),
    };

    return ok({ detail });
  });
}
