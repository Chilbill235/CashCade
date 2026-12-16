import { randomBytes } from 'node:crypto';
import { HttpError } from './api';
import { one, tx } from './db';
import { notify } from './notify';
import { publish } from './realtime';
import {
  promoRewardDetail,
  promoRewardDisplay,
  promoRewardLabel,
  type PromoRewardType,
} from './promo-shared';
import {
  COMEBACK_WAIVER_DAYS,
  OFFER_BOOST_EXPIRY_DAYS,
  ensurePromoSchema,
} from './promo-perks';
import { creditAccount } from './wallet';
import { syncAchievements } from './achievements';

export { ensurePromoSchema } from './promo-perks';

export type PromoCampaign = {
  id: string;
  code: string;
  type: PromoRewardType;
  amountCents: number;
  subject: string;
  message: string;
  maxClaims: number | null;
  claimsCount: number;
  expiresAt: string | null;
  active: boolean;
  createdAt: string;
};

type PromoCampaignRow = {
  id: string;
  code: string;
  promo_type: string;
  amount_cents: number | string;
  subject: string;
  message: string;
  max_claims: number | null;
  claims_count: number;
  expires_at: string | Date | null;
  active: boolean;
  created_at: string | Date;
};

function mapCampaign(row: PromoCampaignRow): PromoCampaign {
  return {
    id: row.id,
    code: row.code,
    type: (row.promo_type as PromoRewardType) || 'credit',
    amountCents: Number(row.amount_cents),
    subject: row.subject,
    message: row.message,
    maxClaims: row.max_claims,
    claimsCount: Number(row.claims_count),
    expiresAt: row.expires_at ? new Date(row.expires_at).toISOString() : null,
    active: Boolean(row.active),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

const CAMPAIGN_COLUMNS = `id, code, promo_type, amount_cents, subject, message, max_claims, claims_count, expires_at, active, created_at`;

function validateRewardAmount(type: PromoRewardType, amount: number): number {
  const value = Math.trunc(amount);
  if (type === 'comeback') return 100;
  if (type === 'loyalty') {
    if (!Number.isFinite(value) || value < 100 || value > 500_000) {
      throw new HttpError(400, 'Loyalty bonuses must be between 100 and 500,000 XP.', 'bad_reward');
    }
    return value;
  }
  if (!Number.isFinite(value) || value < 100 || value > 1_000_000) {
    throw new HttpError(400, 'Promo rewards must be between $1.00 and $10,000.00.', 'bad_reward');
  }
  return value;
}

/** Creates a one-time-per-account promo link that can grant a reward. */
export async function createPromoCampaign(input: {
  type: PromoRewardType;
  amountCents: number;
  subject: string;
  message: string;
  maxClaims?: number | null;
  expiresInDays?: number;
  createdBy?: string | null;
}): Promise<PromoCampaign> {
  await ensurePromoSchema();
  const amountCents = validateRewardAmount(input.type, input.amountCents);
  const code = randomBytes(18).toString('base64url');
  const expiresInDays = Math.max(1, Math.min(90, input.expiresInDays ?? 14));
  const row = await one<PromoCampaignRow>(
    `insert into promo_campaigns (code, promo_type, amount_cents, subject, message, max_claims, expires_at, created_by)
     values ($1, $2, $3, $4, $5, $6, now() + ($7 || ' days')::interval, $8)
     returning ${CAMPAIGN_COLUMNS}`,
    [
      code,
      input.type,
      amountCents,
      input.subject.slice(0, 180),
      input.message.slice(0, 5000),
      input.maxClaims ?? null,
      String(expiresInDays),
      input.createdBy ?? null,
    ],
  );
  if (!row) throw new HttpError(500, 'Could not create the promo link.', 'promo_create_failed');
  return mapCampaign(row);
}

export async function getPromoCampaign(code: string): Promise<PromoCampaign | null> {
  await ensurePromoSchema();
  const row = await one<PromoCampaignRow>(
    `select ${CAMPAIGN_COLUMNS} from promo_campaigns where code = $1`,
    [code],
  );
  return row ? mapCampaign(row) : null;
}

export async function hasClaimedPromo(campaignId: string, accountId: string): Promise<boolean> {
  await ensurePromoSchema();
  const row = await one<{ id: string }>(
    `select id from promo_claims where campaign_id = $1 and account_id = $2`,
    [campaignId, accountId],
  );
  return Boolean(row);
}

export type PromoClaimResult = {
  amountCents: number;
  balanceCents: number;
  balanceChanged: boolean;
  label: string;
  display: string;
  message: string;
  campaign: PromoCampaign;
};

/** Grants the campaign reward once per account inside a locked transaction. */
export async function claimPromoReward(code: string, accountId: string): Promise<PromoClaimResult> {
  await ensurePromoSchema();
  const outcome = await tx(async (client) => {
    const campaignResult = await client.query(
      `select ${CAMPAIGN_COLUMNS} from promo_campaigns where code = $1 for update`,
      [code],
    );
    const row = campaignResult.rows[0] as PromoCampaignRow | undefined;
    if (!row) throw new HttpError(404, 'This promo link was not found.', 'promo_not_found');
    const campaign = mapCampaign(row);
    if (!campaign.active) {
      throw new HttpError(410, 'This promo is closed.', 'promo_closed');
    }
    const existing = await client.query(
      `select id from promo_claims where campaign_id = $1 and account_id = $2`,
      [campaign.id, accountId],
    );
    if (existing.rows[0]) {
      throw new HttpError(409, 'You already claimed this reward.', 'promo_already_claimed');
    }
    if (campaign.expiresAt && new Date(campaign.expiresAt).getTime() < Date.now()) {
      throw new HttpError(410, 'This promo link has expired.', 'promo_expired');
    }
    if (campaign.maxClaims != null && campaign.claimsCount >= campaign.maxClaims) {
      throw new HttpError(409, 'This promo has reached its claim limit.', 'promo_limit');
    }

    await client.query(
      `insert into promo_claims (campaign_id, account_id, amount_cents) values ($1, $2, $3)`,
      [campaign.id, accountId, campaign.amountCents],
    );
    await client.query(
      `update promo_campaigns set claims_count = claims_count + 1 where id = $1`,
      [campaign.id],
    );

    const label = promoRewardLabel(campaign.type);
    const balanceRow = await client.query(
      `select balance_cents::float8 as balance_cents from accounts where id = $1`,
      [accountId],
    );
    let balance = Number(balanceRow.rows[0]?.balance_cents ?? 0);
    let balanceChanged = false;

    if (campaign.type === 'credit') {
      balance = await creditAccount(
        client,
        accountId,
        campaign.amountCents,
        'bonus',
        `Promo reward · ${label}`,
        campaign.id,
        { promoType: campaign.type, code: campaign.code },
      );
      balanceChanged = true;
    } else if (campaign.type === 'offer_boost') {
      // Paid on top of the next approved offer; it does not touch the balance now.
      await client.query(
        `insert into promo_perks (account_id, campaign_id, perk_type, amount_cents, expires_at)
         values ($1, $2, 'offer_boost', $3, now() + ($4 || ' days')::interval)`,
        [accountId, campaign.id, campaign.amountCents, String(OFFER_BOOST_EXPIRY_DAYS)],
      );
    } else if (campaign.type === 'loyalty') {
      // XP only: no cash is added, but the level can go up right away.
      await client.query(
        `update accounts set xp = xp + $2, updated_at = now() where id = $1`,
        [accountId, campaign.amountCents],
      );
    } else if (campaign.type === 'comeback') {
      await client.query(
        `update accounts
            set cashout_waiver_until = greatest(coalesce(cashout_waiver_until, now()), now()) + ($2 || ' days')::interval,
                updated_at = now()
          where id = $1`,
        [accountId, String(COMEBACK_WAIVER_DAYS)],
      );
    }

    return { campaign, balance, balanceChanged, label };
  });

  const display = promoRewardDisplay(outcome.campaign.type, outcome.campaign.amountCents);
  const message =
    outcome.campaign.type === 'credit'
      ? `${display} was added to your balance.`
      : outcome.campaign.type === 'offer_boost'
        ? `${display} offer boost is active. It lands on top of your next approved offer.`
        : outcome.campaign.type === 'loyalty'
          ? `+${display} was added to your account.`
          : `Cashout minimum waived for ${COMEBACK_WAIVER_DAYS} days. Any available balance can be withdrawn.`;

  await notify({
    accountId,
    type: 'bonus',
    title: `${outcome.label} claimed`,
    body: message,
    url: outcome.campaign.type === 'comeback' ? '/dashboard/cashout' : '/dashboard/rewards',
    bypassPrefs: true,
  }).catch(() => null);
  await publish(accountId, 'wallet', {
    balanceCents: outcome.balance,
    balanceChanged: outcome.balanceChanged,
    promoType: outcome.campaign.type,
  });
  await syncAchievements(accountId).catch(() => undefined);

  return {
    amountCents: outcome.campaign.amountCents,
    balanceCents: outcome.balance,
    balanceChanged: outcome.balanceChanged,
    label: outcome.label,
    display,
    message: `${message} ${promoRewardDetail(outcome.campaign.type)}`.trim(),
    campaign: outcome.campaign,
  };
}
