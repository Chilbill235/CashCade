import { randomBytes } from 'node:crypto';
import { HttpError } from './api';
import { one, query, tx } from './db';
import { notify } from './notify';
import { publish } from './realtime';
import { promoRewardAmount, promoRewardLabel, type PromoRewardType } from './promo-shared';
import { creditAccount } from './wallet';

let schemaReady: Promise<void> | null = null;

/** Creates the promo tables once per server process. Safe to call often. */
export function ensurePromoSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      await query(`
        create table if not exists promo_campaigns (
          id uuid primary key default gen_random_uuid(),
          code text not null unique,
          promo_type text not null default 'credit',
          amount_cents integer not null check (amount_cents > 0 and amount_cents <= 1000000),
          subject text not null default '',
          message text not null default '',
          max_claims integer,
          claims_count integer not null default 0,
          expires_at timestamptz,
          active boolean not null default true,
          created_by uuid references accounts(id) on delete set null,
          created_at timestamptz not null default now()
        )
      `);
      await query(`
        create table if not exists promo_claims (
          id uuid primary key default gen_random_uuid(),
          campaign_id uuid not null references promo_campaigns(id) on delete cascade,
          account_id uuid not null references accounts(id) on delete cascade,
          amount_cents integer not null,
          claimed_at timestamptz not null default now(),
          unique (campaign_id, account_id)
        )
      `);
      await query(`create index if not exists promo_claims_account_idx on promo_claims (account_id, claimed_at desc)`);
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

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

/** Creates a one-time-per-account promo link that can grant a credit. */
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
  const amountCents = Math.trunc(input.amountCents);
  if (!Number.isFinite(amountCents) || amountCents < 100 || amountCents > 1_000_000) {
    throw new HttpError(400, 'Promo rewards must be between $1.00 and $10,000.00.', 'bad_reward');
  }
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

/** Grants the campaign credit once per account inside a locked transaction. */
export async function claimPromoReward(code: string, accountId: string): Promise<{
  amountCents: number;
  balanceCents: number;
  label: string;
  campaign: PromoCampaign;
}> {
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
    const balance = await creditAccount(
      client,
      accountId,
      campaign.amountCents,
      'bonus',
      `Promo reward · ${label}`,
      campaign.id,
      { promoType: campaign.type, code: campaign.code },
    );
    return { campaign, balance, label };
  });

  await notify({
    accountId,
    type: 'bonus',
    title: `${outcome.label} claimed`,
    body: `${promoRewardAmount(outcome.campaign.amountCents)} was added to your balance.`,
    url: '/dashboard/rewards',
    bypassPrefs: true,
  }).catch(() => null);
  await publish(accountId, 'wallet', { balanceCents: outcome.balance });

  return {
    amountCents: outcome.campaign.amountCents,
    balanceCents: outcome.balance,
    label: outcome.label,
    campaign: outcome.campaign,
  };
}
