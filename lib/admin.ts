import { one, query, tx } from './db';
import { HttpError, normalizeIp } from './api';
import type { Account } from './auth';
import { creditAccount } from './wallet';
import { notify } from './notify';
import { deleteSessions, logAudit } from './auth';
import { clearIpBanCache } from './moderation';
import { publish } from './realtime';
import { banAccountDevices, unbanAccountDevices } from './device';
import { getOwnerAlertCount, getOwnerAlerts, raiseOwnerAlert, type OwnerAlert } from './alerts';
import { getAdsSettings } from './settings';
import { ensureSecuritySchema } from './security';
import { getMaintenanceSettings } from './maintenance';
import { demoPayoutsEnabled, paymentsConfigured } from './nowpayments';
import { getModerationSettings, normalizeModerationSettings, type ModerationSettings, type ModerationBotSummary } from './moderation-settings';
import { reviewOfferSubmission } from './offers/service';
import {
  ensureModerationSchema,
  evaluateAutoBot,
  getBotSummary,
  learnFromStaffDecision,
  recordBotFeedback,
} from './moderation-bot';
import { findOffer } from './offers/catalog';
import { statusViewFor } from './account-status';

export type AdminStats = {
  accounts: number;
  active: number;
  banned: number;
  frozen: number;
  owners: number;
  signupsToday: number;
  offersToday: number;
  paidTodayCents: number;
  balanceTotalCents: number;
  pendingWithdrawals: number;
  totalPayoutsCents: number;
  completedWithdrawals: number;
  ipBans: number;
  deviceBans: number;
  offerEvents24h: number;
  autoHolds24h: number;
  pendingReviews: number;
  adBreaksToday: number;
  adRewardsTodayCents: number;
  adRewards7dCents: number;
  adAccounts7d: number;
  adBreaks7d: number;
  adsEnabled: boolean;
  adRevenuePerBreakCents: number;
  adEstRevenueTodayCents: number;
  adEstRevenue7dCents: number;
  adNetTodayCents: number;
  adNet7dCents: number;
  adSeries: Array<{ date: string; breaks: number; rewardsCents: number; netCents: number }>;
};

export type AdminUser = {
  id: string;
  email: string;
  username: string;
  role: string;
  status: string;
  statusReason: string | null;
  /** End of a temporary ban/freeze; null when permanent or active. */
  statusUntil: string | null;
  balanceCents: number;
  lifetimeEarnedCents: number;
  xp: number;
  createdAt: string;
  lastLoginAt: string | null;
  offersCompleted: number;
  sessions: number;
  lastIp: string | null;
  devices: number;
  deviceId: string | null;
  fingerprint: string | null;
  deviceCountry: string | null;
  vpnSuspected: boolean;
  riskScore: number;
  /** True when staff (or the auto bot) holds every offer for review. */
  holdOffers: boolean;
  warningCount: number;
  totalCashedOutCents: number;
  cashoutCount: number;
  totpEnabled: boolean;
  phoneVerified: boolean;
  phoneNumber: string | null;
};

export type FraudReportStatus = 'open' | 'investigating' | 'confirmed' | 'dismissed';

export type FraudGroup = {
  ip: string;
  status: FraudReportStatus;
  accounts: number;
  events: number;
  lastSeen: string;
  usernames: string[];
  offers: string[];
  accountsDetail: Array<{ id: string; username: string; status: string; role?: string }>;
};

export type AdminIpBan = {
  ip: string;
  reason: string;
  createdAt: string;
  expiresAt: string | null;
  createdBy: string | null;
  createdByRole: string | null;
  accountsSeen: number;
};

export type AdminDeviceBan = {
  deviceId: string;
  fingerprint: string | null;
  reason: string;
  account: string | null;
  createdAt: string;
  expiresAt: string | null;
  createdBy: string | null;
};

export type AdminOfferReview = {
  id: string;
  accountId: string;
  username: string;
  email: string;
  accountStatus: string;
  riskScore: number;
  offerId: string;
  offerTitle: string;
  brand: string;
  category: string;
  payoutCents: number;
  submittedAt: string;
  startedAt: string;
  source: string;
  sameNetworkFlags: number;
  meta: Record<string, unknown>;
};

export type AdminModAction = {
  id: number;
  action: string;
  reason: string | null;
  createdAt: string;
  admin: string | null;
  adminRole: string | null;
  target: string | null;
  targetId: string | null;
  ip: string | null;
  meta: Record<string, unknown>;
};

export type AdminSignal = {
  id: number;
  action: string;
  account: string | null;
  ip: string | null;
  createdAt: string;
};

export type AdminSummary = {
  stats: AdminStats;
  users: AdminUser[];
  reports: FraudGroup[];
  ipBans: AdminIpBan[];
  deviceBans: AdminDeviceBan[];
  audit: AdminModAction[];
  signals: AdminSignal[];
  /** Offer completions held until a mod/owner confirms them. */
  offerReviews: AdminOfferReview[];
  /** Current moderation rules from the Moderation tab. */
  moderation: ModerationSettings;
  /** Learned state and recent decisions of the auto-moderation bot. */
  bot: ModerationBotSummary;
  /** Trust & safety alert feed for staff accounts. */
  alerts: OwnerAlert[];
  alertCount: { unread: number; total: number };
  maintenance: {
    enabled: boolean;
    title: string;
    message: string;
    endsAt: string | null;
    updatedAt: string | null;
    updatedBy: string | null;
  };
  providers: {
    payoutsConfigured: boolean;
    demoPayouts: boolean;
  };
  search: string;
  generatedAt: string;
};

const iso = (value: unknown) => (value ? new Date(value as string).toISOString() : null);

export async function getAdminSummary(
  search = '',
  viewerRole: string = 'owner',
): Promise<AdminSummary> {
  const term = search.trim();
  const pattern = `%${term.replace(/[%_]/g, '')}%`;
  const showAlerts = viewerRole === 'owner' || viewerRole === 'admin' || viewerRole === 'mod';
  await Promise.all([
    ensureSecuritySchema().catch(() => undefined),
    ensureModerationSchema().catch(() => undefined),
  ]);

  const [statsRow, userRows, reportRows, banRows, deviceBanRows, auditRows, signalRows, reviewRows] = await Promise.all([
    one<any>(`select
        -- The owner account is intentionally kept out of the Users tab and its
        -- counts. The list shows signed-up users (including moderators) only.
        (select count(*) from accounts where role <> 'owner')::int as accounts,
        (select count(*) from accounts where status = 'active' and role <> 'owner')::int as active,
        (select count(*) from accounts
          where role <> 'owner' and status = 'banned' and (status_until is null or status_until > now()))::int as banned,
        (select count(*) from accounts
          where role <> 'owner' and status = 'frozen' and (status_until is null or status_until > now()))::int as frozen,
        (select count(*) from accounts where role = 'owner')::int as owners,
        (select count(*) from accounts where role <> 'owner' and created_at >= date_trunc('day', now()))::int as signups_today,
        (select count(*) from offer_progress where status = 'completed' and completed_at >= date_trunc('day', now()))::int as offers_today,
        (select coalesce(sum(amount_cents), 0)::float8 from ledger
          where kind = 'earning' and created_at >= date_trunc('day', now()))::float8 as paid_today,
        (select coalesce(sum(balance_cents), 0)::float8 from accounts where role <> 'owner')::float8 as balance_total,
        (select count(*) from withdrawals where status in ('queued', 'processing', 'sent'))::int as pending_withdrawals,
        (select coalesce(sum(amount_cents), 0)::float8 from withdrawals
          where status = 'completed')::float8 as total_payouts,
        (select count(*) from withdrawals where status = 'completed')::int as completed_withdrawals,
        (select count(*) from ip_bans where expires_at is null or expires_at > now())::int as ip_bans,
        (select count(*) from device_bans where expires_at is null or expires_at > now())::int as device_bans,
        (select count(*) from offer_events where created_at >= now() - interval '24 hours')::int as offer_events,
        (select count(*) from audit_log where action = 'auto_hold' and created_at >= now() - interval '24 hours')::int as auto_holds,
        (select count(*) from offer_progress where status = 'pending_review')::int as pending_reviews`),
    query<any>(
      `select a.id, a.email, a.username, a.role,
              -- A temporary restriction that has run out reads as active here
              -- too, so the console never shows a stale red badge.
              case when a.status <> 'active' and a.status_until is not null and a.status_until <= now()
                   then 'active' else a.status end as status,
              case when a.status <> 'active' and a.status_until is not null and a.status_until <= now()
                   then null else a.status_reason end as status_reason,
              case when a.status <> 'active' and a.status_until is not null and a.status_until <= now()
                   then null else a.status_until end as status_until,
              a.balance_cents::float8 as balance_cents,
              a.lifetime_earned_cents::float8 as lifetime_earned_cents,
              a.risk_score, a.xp, a.created_at, a.last_login_at,
              coalesce((to_jsonb(a)->>'hold_offers')::boolean, false) as hold_offers,
              coalesce((to_jsonb(a)->>'warning_count')::int, 0) as warning_count,
              a.total_cashed_out_cents::float8 as total_cashed_out_cents,
              a.cashout_count,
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
        where ($1 = ''
            or a.email ilike $2 or a.username ilike $2 or a.id::text = $1
            or exists (select 1 from sessions s where s.account_id = a.id and s.ip = $1)
            or exists (select 1 from device_profiles dp where dp.account_id = a.id and dp.ip = $1)
            or exists (select 1 from wallet_addresses w where w.account_id = a.id and w.address ilike $2))
        order by a.created_at desc
        limit 60`,
      [term, pattern],
    ),
    query<any>(
      `select e.ip,
              count(distinct e.account_id)::int as accounts,
              count(*)::int as events,
              max(e.created_at) as last_seen,
              array_agg(distinct a.username) as usernames,
              array_agg(distinct e.offer_id) as offers,
              json_agg(distinct jsonb_build_object('id', e.account_id::text, 'username', a.username, 'status', a.status, 'role', a.role)) as account_list,
              bool_or(a.status = 'frozen') as any_frozen,
              exists (select 1 from mod_actions m where m.action = 'dismiss_report' and m.ip = e.ip) as dismissed,
              exists (select 1 from ip_bans b where b.ip = e.ip and (b.expires_at is null or b.expires_at > now())) as confirmed
         from offer_events e
         join accounts a on a.id = e.account_id
        where e.ip is not null and e.ip <> ''
          and e.created_at > now() - interval '30 days'
        group by e.ip
       having count(distinct e.account_id) > 1
        order by accounts desc, last_seen desc
        limit 25`,
    ),
    query<any>(
      `select b.ip, b.reason, b.created_at, b.expires_at, a.username as created_by, a.role as created_by_role,
              (select count(distinct t.account_id)::int from (
                 select account_id from offer_events where ip = b.ip
                 union select account_id from sessions where ip = b.ip
                 union select account_id from device_profiles where ip = b.ip
               ) t) as accounts_seen
         from ip_bans b left join accounts a on a.id = b.created_by
        order by b.created_at desc limit 60`,
    ),
    query<any>(
      `select b.device_id, b.fingerprint, b.reason, b.created_at, b.expires_at,
              a.username as created_by,
              (select o.username
                 from device_profiles d join accounts o on o.id = d.account_id
                where d.device_id = b.device_id
                order by d.last_seen_at desc limit 1) as device_owner
         from device_bans b left join accounts a on a.id = b.created_by
        order by b.created_at desc limit 60`,
    ),
    query<any>(
      `select m.id, m.action, m.reason, m.created_at, m.ip, m.meta,
              admin.username as admin, admin.role as admin_role,
              target.username as target, m.target_account_id as target_id
         from mod_actions m
         left join accounts admin on admin.id = m.admin_id
         left join accounts target on target.id = m.target_account_id
        order by m.created_at desc limit 40`,
    ),
    query<any>(
      `select l.id, l.action, l.ip, l.created_at, a.username as account
         from audit_log l left join accounts a on a.id = l.account_id
        order by l.created_at desc limit 25`,
    ),
    query<any>(
      `select p.id, p.account_id, p.offer_id, p.source, p.payout_cents::float8 as payout_cents,
              p.started_at, p.completed_at, p.meta,
              a.username, a.email, a.status as account_status, a.risk_score,
              (select count(*)::int from offer_events e
                where e.account_id = p.account_id and e.kind = 'fraud_flag'
                  and e.created_at > now() - interval '24 hours') as same_network_flags
         from offer_progress p
         join accounts a on a.id = p.account_id
        where p.status = 'pending_review'
        order by p.completed_at asc nulls last
        limit 60`,
    ).catch(() => [] as any[]),
  ]);

  const [alerts, alertCount, maintenanceSettings, moderationSettings] = await Promise.all([
    showAlerts ? getOwnerAlerts(60).catch(() => [] as OwnerAlert[]) : Promise.resolve([] as OwnerAlert[]),
    showAlerts ? getOwnerAlertCount().catch(() => ({ unread: 0, total: 0 })) : Promise.resolve({ unread: 0, total: 0 }),
    getMaintenanceSettings().catch(() => ({ enabled: false, title: '', message: '', endsAt: null, updatedAt: null, updatedBy: null })),
    getModerationSettings().catch(() => normalizeModerationSettings({})),
  ]);

  // Ad monetization: what the rewarded breaks cost versus how much they run.
  // Read separately so a database without the table still loads the console.
  const [adRow, adSeriesRows, adsSettings] = await Promise.all([
    one<any>(
      `select
         (select count(*) from ad_break_sessions
           where started_at >= date_trunc('day', now()))::int as breaks_today,
         (select coalesce(sum(reward_cents), 0)::float8 from ad_break_sessions
           where claimed_at >= date_trunc('day', now()))::float8 as rewards_today,
         (select coalesce(sum(reward_cents), 0)::float8 from ad_break_sessions
           where claimed_at >= now() - interval '7 days')::float8 as rewards_7d,
         (select count(distinct account_id) from ad_break_sessions
           where claimed_at >= now() - interval '7 days')::int as accounts_7d,
         (select count(*) from ad_break_sessions
           where started_at >= now() - interval '7 days')::int as breaks_7d`,
    ).catch(() => null),
    // Seven days including today, with zero-days filled in, so the chart never
    // skips a day just because nobody watched a break.
    query<any>(
      `select to_char(d.day, 'YYYY-MM-DD') as date,
              (select count(*) from ad_break_sessions b
                 where b.started_at >= d.day and b.started_at < d.day + interval '1 day')::int as breaks,
              (select coalesce(sum(reward_cents), 0)::float8 from ad_break_sessions b
                 where b.claimed_at >= d.day and b.claimed_at < d.day + interval '1 day')::float8 as rewards
         from generate_series(current_date - interval '6 days', current_date, interval '1 day') as d(day)
        order by d.day`,
    ).catch(() => [] as any[]),
    getAdsSettings().catch(() => ({ enabled: true, revenuePerBreakCents: 1 })),
  ]);

  const stats: AdminStats = {
    accounts: Number(statsRow?.accounts ?? 0),
    active: Number(statsRow?.active ?? 0),
    banned: Number(statsRow?.banned ?? 0),
    frozen: Number(statsRow?.frozen ?? 0),
    owners: Number(statsRow?.owners ?? 0),
    signupsToday: Number(statsRow?.signups_today ?? 0),
    offersToday: Number(statsRow?.offers_today ?? 0),
    paidTodayCents: Number(statsRow?.paid_today ?? 0),
    balanceTotalCents: Number(statsRow?.balance_total ?? 0),
    pendingWithdrawals: Number(statsRow?.pending_withdrawals ?? 0),
    totalPayoutsCents: Number(statsRow?.total_payouts ?? 0),
    completedWithdrawals: Number(statsRow?.completed_withdrawals ?? 0),
    ipBans: Number(statsRow?.ip_bans ?? 0),
    deviceBans: Number(statsRow?.device_bans ?? 0),
    offerEvents24h: Number(statsRow?.offer_events ?? 0),
    autoHolds24h: Number(statsRow?.auto_holds ?? 0),
    pendingReviews: Number(statsRow?.pending_reviews ?? 0),
    adBreaksToday: Number(adRow?.breaks_today ?? 0),
    adRewardsTodayCents: Number(adRow?.rewards_today ?? 0),
    adRewards7dCents: Number(adRow?.rewards_7d ?? 0),
    adAccounts7d: Number(adRow?.accounts_7d ?? 0),
    adBreaks7d: Number(adRow?.breaks_7d ?? 0),
    adsEnabled: adsSettings.enabled,
    ...(() => {
      // Revenue is an estimate the owner supplies; net is what the breaks cost
      // after it, which is the only number that answers "are we making it back".
      const rev = Math.max(0, Number(adsSettings.revenuePerBreakCents) || 0);
      const breaksToday = Number(adRow?.breaks_today ?? 0);
      const breaks7d = Number(adRow?.breaks_7d ?? 0);
      const rewardsToday = Number(adRow?.rewards_today ?? 0);
      const rewards7d = Number(adRow?.rewards_7d ?? 0);
      const estToday = Math.round(breaksToday * rev);
      const est7d = Math.round(breaks7d * rev);
      return {
        adRevenuePerBreakCents: rev,
        adEstRevenueTodayCents: estToday,
        adEstRevenue7dCents: est7d,
        adNetTodayCents: estToday - rewardsToday,
        adNet7dCents: est7d - rewards7d,
        adSeries: adSeriesRows.map((row) => {
          const breaks = Number(row.breaks ?? 0);
          const rewardsCents = Number(row.rewards ?? 0);
          return {
            date: String(row.date),
            breaks,
            rewardsCents,
            netCents: Math.round(breaks * rev) - rewardsCents,
          };
        }),
      };
    })(),
  };

  return {
    stats,
    users: userRows.map((row) => ({
      id: row.id,
      email: row.email,
      username: row.username,
      role: row.role,
      status: row.status,
      statusReason: row.status_reason ?? null,
      statusUntil: iso(row.status_until),
      balanceCents: Number(row.balance_cents ?? 0),
      lifetimeEarnedCents: Number(row.lifetime_earned_cents ?? 0),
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
      totalCashedOutCents: Number(row.total_cashed_out_cents ?? 0),
      cashoutCount: Number(row.cashout_count ?? 0),
      totpEnabled: Boolean(row.totp_enabled),
      phoneVerified: Boolean(row.phone_verified),
      phoneNumber: row.phone_number ?? null,
    })),
    reports: reportRows.map((row) => ({
      ip: row.ip,
      status: (row.dismissed
        ? 'dismissed'
        : row.confirmed
          ? 'confirmed'
          : row.any_frozen
            ? 'investigating'
            : 'open') as FraudReportStatus,
      accounts: Number(row.accounts ?? 0),
      events: Number(row.events ?? 0),
      lastSeen: iso(row.last_seen) ?? new Date().toISOString(),
      usernames: (row.usernames ?? []).filter(Boolean),
      offers: (row.offers ?? []).filter(Boolean),
      accountsDetail: (row.account_list ?? []).filter((entry: any) => Boolean(entry?.id)),
    })),
    ipBans: banRows.map((row) => ({
      ip: row.ip,
      reason: row.reason,
      createdAt: iso(row.created_at) ?? new Date().toISOString(),
      expiresAt: iso(row.expires_at),
      createdBy: row.created_by ?? null,
      createdByRole: row.created_by_role ?? null,
      accountsSeen: Number(row.accounts_seen ?? 0),
    })),
    deviceBans: deviceBanRows.map((row) => ({
      deviceId: row.device_id,
      fingerprint: row.fingerprint ?? null,
      reason: row.reason,
      account: row.device_owner ?? null,
      createdAt: iso(row.created_at) ?? new Date().toISOString(),
      expiresAt: iso(row.expires_at),
      createdBy: row.created_by ?? null,
    })),
    audit: auditRows.map((row) => ({
      id: Number(row.id),
      action: row.action,
      reason: row.reason ?? null,
      createdAt: iso(row.created_at) ?? new Date().toISOString(),
      admin: row.admin ?? null,
      adminRole: row.admin_role ?? null,
      target: row.target ?? null,
      targetId: row.target_id ?? null,
      ip: row.ip ?? null,
      meta: row.meta && typeof row.meta === 'object' ? row.meta : {},
    })),
    signals: signalRows.map((row) => ({
      id: Number(row.id),
      action: row.action,
      account: row.account ?? null,
      ip: row.ip ?? null,
      createdAt: iso(row.created_at) ?? new Date().toISOString(),
    })),
    offerReviews: reviewRows.map((row) => {
      const catalogOffer = findOffer(String(row.offer_id));
      return {
        id: String(row.id),
        accountId: String(row.account_id),
        username: String(row.username ?? 'Unknown'),
        email: String(row.email ?? ''),
        accountStatus: String(row.account_status ?? 'active'),
        riskScore: Number(row.risk_score ?? 0),
        offerId: String(row.offer_id),
        offerTitle: catalogOffer?.title ?? String(row.offer_id),
        brand: catalogOffer?.brand ?? 'Offer',
        category: catalogOffer?.category ?? 'task',
        payoutCents: Number(row.payout_cents ?? 0),
        submittedAt: iso(row.completed_at) ?? new Date().toISOString(),
        startedAt: iso(row.started_at) ?? new Date().toISOString(),
        source: String(row.source ?? 'web'),
        sameNetworkFlags: Number(row.same_network_flags ?? 0),
        meta: row.meta && typeof row.meta === 'object' ? (row.meta as Record<string, unknown>) : {},
      };
    }),
    moderation: moderationSettings,
    bot: await getBotSummary().catch(() => ({
      bias: 0,
      outcomes: 0,
      adjustments: 0,
      lastAction: null,
      lastAccountId: null,
      lastUsername: null,
      lastReason: null,
      lastAt: null,
      updatedAt: null,
      recent: [],
      thresholds: null,
    })),
    alerts,
    alertCount,
    maintenance: {
      enabled: maintenanceSettings.enabled,
      title: maintenanceSettings.title,
      message: maintenanceSettings.message,
      endsAt: maintenanceSettings.endsAt,
      updatedAt: maintenanceSettings.updatedAt,
      updatedBy: maintenanceSettings.updatedBy,
    },
    providers: {
      payoutsConfigured: paymentsConfigured(),
      demoPayouts: demoPayoutsEnabled(),
    },
    search: term,
    generatedAt: new Date().toISOString(),
  };
}

export type AdminActionInput =
  | { action: 'ban' | 'freeze' | 'suspend' | 'timeout'; accountId: string; reason?: string; hours?: number; minutes?: number }
  | { action: 'unban' | 'unfreeze' | 'unsuspend' | 'untimeout'; accountId: string; reason?: string }
  | { action: 'review_offer'; progressId: string; decision: 'approve' | 'reject'; reason?: string }
  | { action: 'revoke_sessions'; accountId: string }
  | { action: 'credit'; accountId: string; amountCents: number; reason: string }
  | { action: 'warn'; accountId: string; reason: string }
  | { action: 'hold_offers'; accountId: string; enabled?: boolean; reason?: string }
  | { action: 'bot_feedback'; direction: 'harsher' | 'softer'; note?: string }
  | { action: 'set_role'; accountId: string; role: 'user' | 'mod' | 'admin' | 'owner' }
  | { action: 'ban_ip'; ip: string; reason?: string; hours?: number }
  | { action: 'unban_ip'; ip: string }
  | { action: 'dismiss_report'; ip: string; reason?: string }
  | { action: 'ban_device'; deviceId: string; fingerprint?: string; reason?: string; hours?: number }
  | { action: 'unban_device'; deviceId: string }
  | { action: 'reset_2fa'; accountId: string };

const STATUS_LABEL: Record<string, string> = {
  banned: 'banned',
  frozen: 'frozen',
  active: 'active',
};

/** "until 2026-12-12 08:00 UTC", or nothing for a permanent restriction. */
function untilSuffix(until: Date | null): string {
  if (!until) return '';
  return ` until ${until.toISOString().slice(0, 16).replace('T', ' ')} UTC`;
}

export type AssignableRole = 'user' | 'mod' | 'admin' | 'owner';

/** Balance adjustments are owner/admin-only unless explicitly enabled for mods in config. */
export function canAdjustBalancesFor(role: string | null | undefined): boolean {
  if (role === 'owner' || role === 'admin') return true;
  if (role === 'mod') return process.env.MOD_BALANCE_ADJUSTMENTS === 'true' || process.env.MOD_BALANCE_ADJUSTMENTS === '1';
  return false;
}

export function roleDisplayLabel(role: string | null | undefined): string {
  switch ((role ?? 'user').toLowerCase()) {
    case 'owner':
      return 'Owner';
    case 'admin':
      return 'Admin';
    case 'mod':
      return 'Mod';
    default:
      return 'User';
  }
}

function actorBadge(role: string): string {
  return role === 'owner' ? '👑' : '🛡️';
}

/**
 * Role hierarchy:
 * - owner: any target (other owners included), all role changes.
 * - admin: users and mods only; can assign user/mod.
 * - mod: regular users only; cannot change roles or balances.
 */
function assertTargetAccess(
  admin: Account,
  target: { id: string; role: string },
  options: { roleChange?: boolean; assignRole?: string; balance?: boolean } = {},
) {
  const actor = admin.role;
  const targetRole = target.role;
  const elevatedTarget = targetRole === 'admin' || targetRole === 'owner';

  if (options.roleChange) {
    if (actor !== 'owner' && actor !== 'admin') {
      throw new HttpError(403, 'Only owners and admins can change roles.', 'forbidden');
    }
    if (actor === 'admin') {
      if (targetRole !== 'user' && targetRole !== 'mod') {
        throw new HttpError(403, 'Only an owner can change admin or owner roles.', 'owner_required');
      }
      if (options.assignRole && options.assignRole !== 'user' && options.assignRole !== 'mod') {
        throw new HttpError(403, 'Only an owner can assign admin or owner roles.', 'owner_required');
      }
    }
    return;
  }

  if (options.balance) {
    if (!canAdjustBalancesFor(actor)) {
      throw new HttpError(403, 'Only owners and admins can adjust balances.', 'forbidden');
    }
    if (actor === 'mod' && targetRole !== 'user') {
      throw new HttpError(403, 'Moderators can only adjust regular user accounts.', 'forbidden');
    }
    if (actor === 'admin' && elevatedTarget) {
      throw new HttpError(403, 'Only an owner can adjust admin or owner balances.', 'owner_required');
    }
    return;
  }

  if (actor === 'owner') return;
  if (actor === 'admin') {
    if (elevatedTarget) {
      throw new HttpError(403, 'Only an owner can modify admin or owner accounts.', 'owner_required');
    }
    return;
  }
  if (actor === 'mod') {
    if (targetRole !== 'user') {
      throw new HttpError(403, 'Moderators can only act on regular user accounts.', 'forbidden');
    }
    return;
  }
  throw new HttpError(403, 'You do not have permission to perform this action.', 'forbidden');
}

async function requireTargetAccount(accountId: string) {
  const target = await one<{ id: string; username: string; email: string; status: string; role: string }>(
    `select id, username, email, status, role from accounts where id = $1`,
    [accountId],
  );
  if (!target) throw new HttpError(404, 'Account not found.', 'not_found');
  return target;
}

async function writeModAction(input: {
  admin: Account;
  targetId?: string | null;
  action: string;
  reason?: string | null;
  ip?: string | null;
  meta?: Record<string, unknown>;
}) {
  await query(
    `insert into mod_actions (admin_id, target_account_id, action, reason, ip, meta)
     values ($1, $2, $3, $4, $5, $6::jsonb)`,
    [input.admin.id, input.targetId ?? null, input.action, input.reason ?? null, input.ip ?? null, JSON.stringify(input.meta ?? {})],
  );
  await logAudit(input.admin.id, `mod:${input.action}`, {
    ip: input.ip ?? undefined,
    target: input.targetId ?? null,
    reason: input.reason ?? null,
    ...input.meta,
  });
}

/**
 * Nudges every other staff console when a moderation change happens, so a mod
 * sees another mod's ban/freeze/role change without waiting for a reload.
 */
async function publishStaffRefresh(action: string, targetId: string | null) {
  const staff = await query<{ id: string }>(
    `select id from accounts where role in ('owner', 'admin', 'mod')`,
  ).catch(() => []);
  await Promise.allSettled(
    staff.map((row) => publish(row.id, 'admin_users_changed', { action, targetId })),
  );
}

export async function runAdminAction(admin: Account, input: AdminActionInput) {
  switch (input.action) {
    case 'ban':
    case 'freeze':
    case 'suspend':
    case 'timeout':
    case 'unban':
    case 'unfreeze':
    case 'unsuspend':
    case 'untimeout': {
      const target = await requireTargetAccount(input.accountId);
      assertTargetAccess(admin, target);
      if (target.id === admin.id) {
        throw new HttpError(400, 'You cannot change your own account status.', 'self_action');
      }
      const moderation = await getModerationSettings().catch(() => normalizeModerationSettings({}));
      const restoring =
        input.action === 'unban' ||
        input.action === 'unfreeze' ||
        input.action === 'unsuspend' ||
        input.action === 'untimeout';
      const next = restoring
        ? 'active'
        : input.action === 'ban'
          ? 'banned'
          : input.action === 'freeze'
            ? 'frozen'
            : input.action === 'suspend'
              ? 'suspended'
              : 'timeout';
      const defaultReason =
        next === 'banned'
          ? moderation.defaultBanReason
          : next === 'frozen'
            ? moderation.defaultFreezeReason
            : next === 'suspended'
              ? moderation.defaultSuspendReason
              : moderation.defaultTimeoutReason;
      const reason = input.reason?.trim() || (restoring ? null : defaultReason || 'Offer policy violation');

      // A duration turns the restriction into a temporary one; the account
      // lifts itself when it expires (see releaseExpiredRestriction).
      let minutes = 0;
      if (!restoring) {
        const explicitMinutes =
          'minutes' in input && typeof input.minutes === 'number' && input.minutes > 0
            ? Math.trunc(input.minutes)
            : 0;
        if (explicitMinutes > 0) {
          minutes = explicitMinutes;
        } else {
          const hasHours = 'hours' in input && typeof input.hours === 'number' && input.hours > 0;
          const requestedHours = hasHours
            ? Math.trunc(input.hours as number)
            : next === 'banned'
              ? moderation.defaultBanHours
              : next === 'frozen'
                ? moderation.defaultFreezeHours
                : next === 'suspended'
                  ? moderation.defaultSuspendHours
                  : moderation.defaultTimeoutMinutes / 60;
          minutes = next === 'timeout' && requestedHours <= 0 ? moderation.defaultTimeoutMinutes : Math.max(0, requestedHours) * 60;
        }
        if (next === 'timeout' && minutes <= 0) minutes = moderation.defaultTimeoutMinutes;
        minutes = Math.min(minutes, 60 * 24 * 365);
      }
      const until = minutes > 0 ? new Date(Date.now() + minutes * 60_000) : null;

      await query(
        `update accounts set status = $2, status_reason = $3, status_until = $4, updated_at = now() where id = $1`,
        [target.id, next, reason, until],
      );

      if (next === 'banned' || next === 'suspended') {
        // A ban or suspension ends every live session immediately, otherwise an
        // open tab keeps its cookie until expiry. Device bans are only created
        // for a permanent ban: a temporary one would leave permanent blocks.
        await deleteSessions(target.id).catch(() => undefined);
        if (next === 'banned' && !until) {
          await banAccountDevices(target.id, admin.id, reason ?? 'Account ban');
        }
      } else if (input.action === 'unban') {
        // Only an unban clears the hardware blocks a ban created.
        await unbanAccountDevices(target.id);
      }

      const view = statusViewFor(next);
      const untilIso = until?.toISOString() ?? null;
      // Push the status change before notifications so an open tab reacts even
      // if a notification write fails. Both `until` and `statusUntil` are sent so
      // older clients keep working.
      await publish(target.id, 'account_status', {
        status: next,
        reason,
        until: untilIso,
        statusUntil: untilIso,
        state: view.state,
      });
      await publishStaffRefresh(`status:${input.action}`, target.id);

      // Account-status notices bypass preferences: someone whose income on the
      // site was just paused must not miss it because "offer updates" is off.
      if (next === 'active') {
        await notify({
          accountId: target.id,
          type: 'system',
          title: 'Account restored',
          body: 'Your account is active again. Offers and cashouts are available.',
          url: '/dashboard',
          toastKey: 'account-status:active',
          bypassPrefs: true,
        });
      } else {
        const labels: Record<string, { name: string; action: string }> = {
          banned: { name: 'banned', action: 'banned' },
          frozen: { name: 'frozen', action: 'frozen' },
          suspended: { name: 'suspended', action: 'suspended' },
          timeout: { name: 'on a timeout', action: 'timed out' },
        };
        const copy = labels[next] ?? { name: next, action: next };
        await notify({
          accountId: target.id,
          type: 'system',
          title: until ? `Account ${copy.name} temporarily` : `Account ${copy.name}`,
          body: `Your account was ${copy.action}: ${reason}.${until ? ` This lifts automatically${untilSuffix(until)}.` : ' Open your status page for the appeal details.'}`,
          url: `/suspended?state=${view.state}`,
          priority: 'high',
          toastKey: `account-status:${next}`,
          bypassPrefs: true,
        });
      }

      await writeModAction({
        admin,
        targetId: target.id,
        action: input.action,
        reason,
        meta: { status: next, statusUntil: untilIso, minutes: minutes || null },
      });
      // Teach the auto-mod bot from staff decisions without blocking the action.
      try {
        if (restoring) {
          await learnFromStaffDecision({
            direction: 'softer',
            accountId: target.id,
            actor: admin.username,
            note: `${admin.username} restored ${target.username} (${input.action}).`,
          });
        } else {
          const signal = await one<{ warning_count: number | null; risk_score: number | null }>(
            `select coalesce((to_jsonb(accounts)->>'warning_count')::int, 0) as warning_count,
                    risk_score
               from accounts where id = $1`,
            [target.id],
          );
          const warnings = Number(signal?.warning_count ?? 0);
          const risky = moderation.holdRiskScore > 0 && Number(signal?.risk_score ?? 0) >= moderation.holdRiskScore;
          if (warnings >= 1 || risky) {
            await learnFromStaffDecision({
              direction: 'harsher',
              accountId: target.id,
              actor: admin.username,
              note: `${admin.username} applied ${input.action} to ${target.username} (${warnings} warning${warnings === 1 ? '' : 's'}).`,
            });
          }
        }
      } catch (error) {
        console.warn('[moderation-bot] learning skipped', error);
      }
      if (admin.role !== 'owner' && !restoring) {
        await raiseOwnerAlert({
          kind: 'moderation',
          severity: 'warning',
          title: `${target.username} ${input.action === 'ban' ? 'banned' : input.action === 'freeze' ? 'frozen' : input.action === 'suspend' ? 'suspended' : 'timed out'} by ${admin.username}`,
          body: reason ?? 'No reason provided',
          url: '/dashboard/admin/audit',
          accountId: target.id,
          meta: {
            actor: admin.username,
            actorId: admin.id,
            target: target.username,
            targetId: target.id,
            action: input.action,
            reason: reason ?? null,
            status: next,
            until: untilIso,
          },
        });
      }
      return { ok: true, status: next, target: target.username, statusUntil: untilIso };
    }

    case 'review_offer': {
      const result = await reviewOfferSubmission({
        admin,
        progressId: input.progressId,
        decision: input.decision,
        reason: input.reason,
      });
      // The payout/status change is already saved. Mod log and refresh are
      // best-effort so a logging failure never turns an approval into a 500.
      try {
        await writeModAction({
          admin,
          targetId: null,
          action: input.decision === 'approve' ? 'offer_approve' : 'offer_reject',
          reason: input.reason?.trim() || (input.decision === 'approve' ? 'Offer approved after review' : 'Offer rejected after review'),
          meta: {
            progressId: input.progressId,
            payoutCents: result.payoutCents,
            username: result.username,
            decision: input.decision,
          },
        });
      } catch (error) {
        console.warn('[review_offer] mod log failed', error);
      }
      await publishStaffRefresh('review_offer', null).catch(() => undefined);
      return { ...result };
    }

    case 'reset_2fa': {
      if (admin.role !== 'owner') {
        throw new HttpError(403, 'Only an owner can reset two-factor authentication.', 'forbidden');
      }
      const target = await requireTargetAccount(input.accountId);
      assertTargetAccess(admin, target);
      if (target.id === admin.id) {
        throw new HttpError(400, 'You cannot reset your own two-factor authentication.', 'self_action');
      }
      await ensureSecuritySchema();
      await query(
        `update accounts
            set totp_secret = null, totp_enabled = false, totp_confirmed_at = null,
                totp_backup_codes = '[]'::jsonb, updated_at = now()
          where id = $1`,
        [target.id],
      );
      await publish(target.id, 'account_security', { totpEnabled: false, by: 'owner' });
      await publishStaffRefresh('reset_2fa', target.id);
      await notify({
        accountId: target.id,
        type: 'system',
        title: 'Authenticator 2FA reset',
        body: 'An owner reset two-factor authentication for your account. Set up your authenticator again from Settings → Security.',
        url: '/dashboard/settings?tab=security',
        priority: 'high',
        bypassPrefs: true,
      });
      await writeModAction({ admin, targetId: target.id, action: 'reset_2fa' });
      return { ok: true, target: target.username };
    }

    case 'revoke_sessions': {
      const target = await requireTargetAccount(input.accountId);
      assertTargetAccess(admin, target);
      const removed = await deleteSessions(target.id);
      if (removed.deleted > 0) {
        await publish(target.id, 'sessions_revoked', { deleted: removed.deleted, by: 'admin' });
      }
      await writeModAction({
        admin,
        targetId: target.id,
        action: 'revoke_sessions',
        meta: { revoked: removed.deleted },
      });
      return { ok: true, revoked: removed.deleted };
    }

    case 'credit': {
      const target = await requireTargetAccount(input.accountId);
      assertTargetAccess(admin, target, { balance: true });
      const amount = Math.trunc(input.amountCents);
      if (!Number.isFinite(amount) || amount === 0) {
        throw new HttpError(400, 'Enter a non-zero amount.', 'bad_amount');
      }
      if (Math.abs(amount) > 10_000_000) {
        throw new HttpError(400, 'Adjustments are capped at $100,000.', 'bad_amount');
      }
      const reason = input.reason.trim();
      if (!reason) throw new HttpError(400, 'A reason is required for balance changes.', 'reason_required');

      const balance = await tx(async (client) => {
        const locked = await client.query(`select balance_cents from accounts where id = $1 for update`, [target.id]);
        const current = Number((locked.rows[0] as { balance_cents?: string } | undefined)?.balance_cents ?? 0);
        if (current + amount < 0) {
          throw new HttpError(400, 'That deduction is larger than the current balance.', 'insufficient_balance');
        }
        return creditAccount(
          client,
          target.id,
          amount,
          'adjustment',
          `Owner adjustment · ${reason}`,
          null,
          { admin: admin.username, reason },
        );
      });

      await notify({
        accountId: target.id,
        type: 'bonus',
        title: amount > 0 ? 'Balance adjustment' : 'Balance correction',
        body: `${amount > 0 ? '+' : '-'}$${(Math.abs(amount) / 100).toFixed(2)} · ${reason}`,
        url: '/dashboard/rewards',
        // Money moving on the account is not a preference-gated update.
        bypassPrefs: true,
      });
      await publish(target.id, 'wallet', { balanceCents: balance });
      await writeModAction({
        admin,
        targetId: target.id,
        action: 'credit',
        reason,
        meta: { amountCents: amount, balanceCents: balance },
      });
      return { ok: true, balanceCents: balance };
    }

    case 'warn': {
      const target = await requireTargetAccount(input.accountId);
      assertTargetAccess(admin, target);
      if (target.id === admin.id) {
        throw new HttpError(400, 'You cannot warn your own account.', 'self_action');
      }
      const reason = input.reason.trim();
      if (!reason) {
        throw new HttpError(400, 'Write a short warning for the user.', 'reason_required');
      }
      // A warning is a real notification, not just a log line: it reaches the
      // user in-app and by push even if they muted routine updates.
      await notify({
        accountId: target.id,
        type: 'system',
        title: 'Warning from moderation',
        body: reason,
        url: '/dashboard/support',
        priority: 'high',
        toastKey: `mod-warning:${Date.now()}`,
        bypassPrefs: true,
      });
      await publishStaffRefresh('warn', target.id);
      await writeModAction({ admin, targetId: target.id, action: 'warn', reason });
      let warnings: number | null = null;
      let bot: Awaited<ReturnType<typeof evaluateAutoBot>> | null = null;
      try {
        await ensureModerationSchema();
        const updated = await one<{ warning_count: number | null }>(
          `update accounts
              set warning_count = coalesce(warning_count, 0) + 1,
                  last_warning_at = now(),
                  updated_at = now()
            where id = $1
            returning warning_count`,
          [target.id],
        );
        warnings = Number(updated?.warning_count ?? 1);
        bot = await evaluateAutoBot({
          accountId: target.id,
          actor: admin.id,
          actorUsername: admin.username,
          note: reason,
        });
        await publishStaffRefresh('warn_bot', target.id);
      } catch (error) {
        console.warn('[moderation-bot] warn escalation failed', error);
      }
      return { ok: true, warned: target.username, warnings, bot };
    }

    case 'hold_offers': {
      const target = await requireTargetAccount(input.accountId);
      assertTargetAccess(admin, target);
      if (target.id === admin.id) {
        throw new HttpError(400, 'You cannot change your own offer hold.', 'self_action');
      }
      await ensureModerationSchema();
      const enabled = input.enabled !== false;
      await query(
        `update accounts set hold_offers = $2, updated_at = now() where id = $1`,
        [target.id, enabled],
      );
      const reason = input.reason?.trim() || (enabled ? 'Offers held for review by staff' : 'Offer hold removed by staff');
      await writeModAction({
        admin,
        targetId: target.id,
        action: enabled ? 'hold_offers_on' : 'hold_offers_off',
        reason,
        meta: { holdOffers: enabled },
      });
      await publish(target.id, 'offer_hold_changed', { holdOffers: enabled }).catch(() => undefined);
      await notify({
        accountId: target.id,
        type: 'system',
        title: enabled ? 'Offers held for review' : 'Offer hold removed',
        body: enabled
          ? 'Every offer you complete now waits for a moderator to confirm the credit before it is paid.'
          : 'New offers you complete can credit normally again.',
        url: '/dashboard/offers',
        toastKey: `offer-hold:${enabled ? 'on' : 'off'}:${Date.now()}`,
        bypassPrefs: true,
      }).catch(() => undefined);
      await publishStaffRefresh('hold_offers', target.id);
      return { ok: true, target: target.username, holdOffers: enabled };
    }

    case 'bot_feedback': {
      const state = await recordBotFeedback({
        direction: input.direction,
        note: input.note?.trim() || undefined,
        actor: admin.username,
      });
      await writeModAction({
        admin,
        action: 'bot_feedback',
        reason: input.note?.trim() || (input.direction === 'harsher' ? 'Taught the bot to be stricter' : 'Taught the bot to be softer'),
        meta: { direction: input.direction, bias: state.bias, outcomes: state.outcomes },
      }).catch(() => undefined);
      await publishStaffRefresh('bot_feedback', null);
      return { ok: true, bot: state };
    }

    case 'set_role': {
      const target = await requireTargetAccount(input.accountId);
      if (admin.role !== 'owner' && admin.role !== 'admin') {
        throw new HttpError(403, 'Only owners and admins can change roles.', 'forbidden');
      }
      if (target.id === admin.id) {
        throw new HttpError(400, 'You cannot change your own role.', 'self_action');
      }
      assertTargetAccess(admin, target, { roleChange: true, assignRole: input.role });
      if (input.role === target.role) {
        return { ok: true, role: input.role, unchanged: true };
      }
      if (target.role === 'owner' && input.role !== 'owner') {
        const owners = await one<{ count: number }>(`select count(*)::int as count from accounts where role = 'owner'`);
        if (Number(owners?.count ?? 0) <= 1) {
          throw new HttpError(400, 'At least one owner account is required.', 'last_owner');
        }
      }
      await query(`update accounts set role = $2, updated_at = now() where id = $1`, [target.id, input.role]);
      // Publish before the notification write so an open moderator tab is
      // kicked even if notification delivery has a transient failure.
      await publish(target.id, 'account_role', { role: input.role });
      await publishStaffRefresh('set_role', target.id);
      const nextIsStaff = input.role === 'mod' || input.role === 'admin' || input.role === 'owner';
      await notify({
        accountId: target.id,
        type: 'system',
        title: 'Account permissions updated',
        body: `Your account role is now ${roleDisplayLabel(input.role)}. ${nextIsStaff ? 'You can open the staff console.' : 'Staff tools are no longer available.'}`,
        url: nextIsStaff ? '/dashboard/admin' : '/dashboard',
        priority: 'high',
        toastKey: `account-role:${input.role}`,
        bypassPrefs: true,
      });
      const fromLabel = roleDisplayLabel(target.role);
      const toLabel = roleDisplayLabel(input.role);
      const changeSummary = `Role changed: ${fromLabel} → ${toLabel} by ${actorBadge(admin.role)} ${admin.username}`;
      await writeModAction({
        admin,
        targetId: target.id,
        action: 'set_role',
        reason: changeSummary,
        meta: {
          fromRole: target.role,
          toRole: input.role,
          role: input.role,
          actor: admin.username,
          actorRole: admin.role,
          summary: changeSummary,
        },
      });
      return { ok: true, role: input.role };
    }

    case 'ban_ip': {
      // Strict IP parsing: the old loose hex regex accepted a device id like
      // "5d24f1d5" as an IP, wrote a fake ban row and left the phone logged in.
      const ip = normalizeIp(input.ip);
      if (!ip) {
        const looksLikeDevice = /^[A-Za-z0-9_-]{8,40}$/.test(input.ip.trim());
        throw new HttpError(
          400,
          looksLikeDevice
            ? 'That is a device id, not an IP address. Use "Block a device" below to block that phone or browser.'
            : 'Enter a valid IPv4 or IPv6 address (for example 203.0.113.7).',
          'bad_ip',
        );
      }
      const reason = input.reason?.trim() || 'Offer policy violation';
      const expires = input.hours && input.hours > 0
        ? new Date(Date.now() + Math.min(input.hours, 24 * 365) * 3_600_000)
        : null;
      await query(
        `insert into ip_bans (ip, reason, created_by, expires_at) values ($1, $2, $3, $4)
         on conflict (ip) do update set reason = excluded.reason, created_by = excluded.created_by, expires_at = excluded.expires_at`,
        [ip, reason, admin.id, expires],
      );
      clearIpBanCache(ip);
      // Sign out every live session on this network immediately, so the open
      // browser cannot keep using an old cookie after the ban is saved.
      const killed = await query<{ account_id: string }>(
        `delete from sessions where ip = $1 returning account_id`,
        [ip],
      ).catch((error) => {
        console.warn('[admin] ip session delete failed', error);
        return [] as Array<{ account_id: string }>;
      });
      const signedOut = [...new Set(killed.map((row) => row.account_id))];
      for (const accountId of signedOut) {
        await publish(accountId, 'sessions_revoked', { deleted: 1, ipBan: true, ip });
      }
      await writeModAction({
        admin,
        action: 'ban_ip',
        reason,
        ip,
        meta: { expiresAt: expires?.toISOString() ?? null, signedOut: signedOut.length },
      });
      if (admin.role !== 'owner') {
        await raiseOwnerAlert({
          kind: 'moderation',
          severity: 'warning',
          title: `IP ${ip} blocked by ${admin.username}`,
          body: reason,
          url: '/dashboard/admin/ip-bans',
          meta: {
            actor: admin.username,
            actorId: admin.id,
            action: 'ban_ip',
            ip,
            reason,
            until: expires?.toISOString() ?? null,
          },
        });
      }
      return { ok: true, ip, signedOut: signedOut.length };
    }

    case 'unban_ip': {
      const ip = normalizeIp(input.ip) ?? input.ip.trim();
      await query(`delete from ip_bans where ip = $1`, [ip]);
      clearIpBanCache(ip);
      await writeModAction({ admin, action: 'unban_ip', ip });
      return { ok: true, ip };
    }

    case 'dismiss_report': {
      const ip = normalizeIp(input.ip) ?? input.ip.trim();
      if (!ip) throw new HttpError(400, 'Enter an IP address.', 'bad_ip');
      const reason = input.reason?.trim() || 'Reviewed and dismissed';
      await writeModAction({ admin, action: 'dismiss_report', reason, ip, meta: { ip } });
      await publishStaffRefresh('dismiss_report', null);
      return { ok: true, ip };
    }

    case 'ban_device': {
      // Device bans outlive an account, so only an owner may create one.
      if (admin.role !== 'owner') {
        throw new HttpError(403, 'Only an owner can block devices.', 'forbidden');
      }
      const rawDevice = input.deviceId.trim();
      if (!/^[A-Za-z0-9_-]{4,80}$/.test(rawDevice)) {
        throw new HttpError(
          400,
          'That is not a valid device id. Copy the device id from the user card (the first 8 characters are enough).',
          'bad_device',
        );
      }
      // The admin card shows the first 8 characters of a UUID device id, and
      // admins often type that prefix. Resolve an exact id or a unique prefix
      // to the full stored id before saving, so the ban actually matches.
      const exact = await one<{ device_id: string }>(
        `select device_id from (
           select device_id from device_profiles where device_id = $1
           union select device_id from sessions where device_id = $1
           union select device_id from device_bans where device_id = $1
         ) matches limit 1`,
        [rawDevice],
      ).catch(() => null);
      let deviceId = exact?.device_id ?? null;
      if (!deviceId) {
        const escaped = rawDevice.replace(/[\\%_]/g, '\\$&');
        const matches = await query<{ device_id: string }>(
          `select distinct device_id from (
             select device_id from device_profiles where device_id ilike $1 escape '\\'
             union select device_id from sessions where device_id ilike $1 escape '\\'
             union select device_id from device_bans where device_id ilike $1 escape '\\'
           ) matches where device_id is not null limit 6`,
          [`${escaped}%`],
        ).catch(() => [] as Array<{ device_id: string }>);
        if (matches.length > 1) {
          throw new HttpError(
            409,
            `That prefix matches ${matches.length} devices. Enter more characters or use the Device button on the account.`,
            'ambiguous_device',
          );
        }
        if (matches.length === 1) deviceId = matches[0].device_id;
      }
      if (!deviceId) {
        const fullUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(rawDevice);
        if (!fullUuid) {
          throw new HttpError(
            404,
            `No device matches "${rawDevice}". Open the user card and use the Device button, or enter at least 8 characters of the full device id.`,
            'device_not_found',
          );
        }
        deviceId = rawDevice;
      }
      const providedFingerprint = input.fingerprint?.trim() || null;
      if (providedFingerprint && !/^[a-f0-9]{64}$/.test(providedFingerprint)) {
        throw new HttpError(400, 'That is not a valid device fingerprint.', 'bad_device');
      }
      const profile = await one<{ fingerprint: string | null }>(
        `select fingerprint from device_profiles
          where device_id = $1 or ($2::text is not null and fingerprint = $2)
          order by (fingerprint is not null) desc, last_seen_at desc limit 1`,
        [deviceId, providedFingerprint],
      ).catch(() => null);
      const fingerprint = providedFingerprint ?? profile?.fingerprint ?? null;
      const reason = input.reason?.trim() || 'Fraud / ban evasion';
      const expires = input.hours && input.hours > 0
        ? new Date(Date.now() + Math.min(input.hours, 24 * 365) * 3_600_000)
        : null;
      await query(
        `insert into device_bans (device_id, fingerprint, reason, created_by, expires_at)
         values ($1, $2, $3, $4, $5)
         on conflict (device_id) do update set
           fingerprint = coalesce(excluded.fingerprint, device_bans.fingerprint),
           reason = excluded.reason, created_by = excluded.created_by, expires_at = excluded.expires_at`,
        [deviceId, fingerprint, reason, admin.id, expires],
      );
      // Sign out the blocked device now. Also drop unbound sessions belonging
      // to the accounts that used this device, so a session that missed its
      // device stamp cannot stay logged in behind the ban.
      const matched = await query<{ account_id: string }>(
        `select distinct account_id from device_profiles
          where device_id = $1 or ($2::text is not null and fingerprint = $2)`,
        [deviceId, fingerprint],
      ).catch(() => [] as Array<{ account_id: string }>);
      const matchedAccounts = [...new Set(matched.map((row) => row.account_id))];
      const killed = await query<{ account_id: string }>(
        `delete from sessions
          where device_id = $1
             or ($2::text is not null and fingerprint = $2)
             or (cardinality($3::uuid[]) > 0 and account_id = any($3::uuid[]) and device_id is null)
          returning account_id`,
        [deviceId, fingerprint, matchedAccounts],
      ).catch((error) => {
        console.warn('[admin] device session delete failed', error);
        return [] as Array<{ account_id: string }>;
      });
      const signedOut = [...new Set(killed.map((row) => row.account_id))];
      for (const accountId of signedOut) {
        await publish(accountId, 'sessions_revoked', { deleted: 1, device: true });
      }
      await query(`delete from push_subscriptions where device_id = $1`, [deviceId]).catch(
        () => undefined,
      );
      await writeModAction({
        admin,
        action: 'ban_device',
        reason,
        meta: {
          deviceId,
          fingerprint,
          expiresAt: expires?.toISOString() ?? null,
          input: rawDevice !== deviceId ? rawDevice : undefined,
          signedOut: signedOut.length,
        },
      });
      return { ok: true, deviceId, signedOut: signedOut.length };
    }

    case 'unban_device': {
      if (admin.role !== 'owner') {
        throw new HttpError(403, 'Only an owner can unblock devices.', 'forbidden');
      }
      const rawDevice = input.deviceId.trim();
      const match = await one<{ device_id: string }>(
        `select device_id from device_bans where device_id = $1 limit 1`,
        [rawDevice],
      ).catch(() => null);
      const deviceId = match?.device_id ?? rawDevice;
      await query(`delete from device_bans where device_id = $1`, [deviceId]);
      await writeModAction({ admin, action: 'unban_device', meta: { deviceId } });
      return { ok: true, deviceId };
    }

    default:
      throw new HttpError(400, 'Unknown action.', 'unknown_action');
  }
}

export const ADMIN_STATUS_LABEL = STATUS_LABEL;

export type AdminSearchResults = {
  q: string;
  users: Array<{
    id: string;
    username: string;
    email: string;
    role: string;
    status: string;
    balanceCents: number;
    lastIp: string | null;
    createdAt: string;
  }>;
  withdrawals: Array<{
    id: string;
    username: string | null;
    amountCents: number;
    currency: string;
    network: string;
    status: string;
    txHash: string | null;
    createdAt: string;
  }>;
  ips: Array<{ ip: string; banned: boolean; accounts: number }>;
  tickets: Array<{
    id: string;
    ticketNumber: string | null;
    subject: string;
    status: string;
    category: string;
    username: string | null;
    updatedAt: string;
  }>;
};

export type AdminUserHistoryEntry = {
  id: number;
  action: string;
  reason: string | null;
  createdAt: string;
  admin: string | null;
  adminRole: string | null;
  meta: Record<string, unknown>;
};

export type AdminUserDetail = {
  user: AdminUser & {
    totalCashedOutCents: number;
    cashoutCount: number;
    referralCode: string;
    country: string | null;
  };
  withdrawals: Array<{
    id: string;
    amountCents: number;
    currency: string;
    network: string;
    status: string;
    txHash: string | null;
    createdAt: string;
    completedAt: string | null;
  }>;
  offers: Array<{
    offerId: string;
    status: string;
    source: string;
    payoutCents: number;
    startedAt: string;
    completedAt: string | null;
  }>;
  knownIps: Array<{ ip: string; accounts: number; banned: boolean; lastSeen: string }>;
  modHistory: AdminUserHistoryEntry[];
};
