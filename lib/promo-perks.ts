import { missingColumns, query, relationExists, type Runner } from './db';

let schemaReady: Promise<void> | null = null;

export const OFFER_BOOST_EXPIRY_DAYS = 14;
export const COMEBACK_WAIVER_DAYS = 7;

/**
 * Creates the promo tables once per server process. Safe to call often.
 * Also adds the account column that stores the comeback cashout pass so the
 * wallet and cashout checks can read it from the normal account row.
 */
export function ensurePromoSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = (async () => {
      if (!(await relationExists('public.promo_campaigns'))) {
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
      }
      if (!(await relationExists('public.promo_claims'))) {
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
      }
      if (!(await relationExists('public.promo_claims_account_idx'))) {
        await query(`create index if not exists promo_claims_account_idx on promo_claims (account_id, claimed_at desc)`);
      }
      if (!(await relationExists('public.promo_perks'))) {
        await query(`
          create table if not exists promo_perks (
            id uuid primary key default gen_random_uuid(),
            account_id uuid not null references accounts(id) on delete cascade,
            campaign_id uuid references promo_campaigns(id) on delete set null,
            perk_type text not null,
            amount_cents integer not null default 0,
            expires_at timestamptz,
            consumed_at timestamptz,
            created_at timestamptz not null default now()
          )
        `);
      }
      if (!(await relationExists('public.promo_perks_lookup_idx'))) {
        await query(
          `create index if not exists promo_perks_lookup_idx on promo_perks (account_id, perk_type, consumed_at)`,
        );
      }
      if ((await missingColumns('accounts', ['cashout_waiver_until'])).length) {
        await query(`alter table accounts add column if not exists cashout_waiver_until timestamptz`);
      }
    })().catch((error) => {
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

/**
 * Uses the oldest active offer boost for this account inside an existing locked
 * transaction and returns its value. The caller credits the bonus alongside the
 * offer payout. Returns 0 when no active boost exists.
 */
export async function consumeOfferBoost(client: Runner, accountId: string): Promise<number> {
  const result = await client.query(
    `select id, amount_cents
       from promo_perks
      where account_id = $1
        and perk_type = 'offer_boost'
        and consumed_at is null
        and (expires_at is null or expires_at > now())
      order by created_at asc
      limit 1
      for update`,
    [accountId],
  );
  const perk = result.rows[0] as { id: string; amount_cents: number | string } | undefined;
  if (!perk) return 0;
  await client.query(`update promo_perks set consumed_at = now() where id = $1`, [perk.id]);
  return Math.max(0, Number(perk.amount_cents ?? 0));
}

/** True while the account has an active comeback reward pass, read from the account row JSON. */
export function waiverExpiry(value: unknown): string | null {
  if (!value) return null;
  const time = new Date(value as string).getTime();
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}
