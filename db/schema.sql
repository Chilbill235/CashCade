-- Cashcade schema. Idempotent: safe to run repeatedly.
create extension if not exists "pgcrypto";

create table if not exists accounts (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  username text not null,
  password_hash text not null,
  country text,
  avatar_seed text not null default 'mint',
  balance_cents bigint not null default 0 check (balance_cents >= 0),
  lifetime_earned_cents bigint not null default 0 check (lifetime_earned_cents >= 0),
  total_cashed_out_cents bigint not null default 0 check (total_cashed_out_cents >= 0),
  cashout_count integer not null default 0,
  xp integer not null default 0,
  streak_days integer not null default 0,
  last_reward_at timestamptz,
  referral_code text not null,
  referred_by uuid references accounts(id) on delete set null,
  referral_rewarded boolean not null default false,
  status text not null default 'active',
  risk_score integer not null default 0,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists accounts_email_key on accounts (lower(email));
create unique index if not exists accounts_username_key on accounts (lower(username));
create unique index if not exists accounts_referral_key on accounts (referral_code);

create table if not exists sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  token_hash text not null unique,
  user_agent text,
  ip text,
  device_label text,
  created_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz
);
create index if not exists sessions_account_idx on sessions (account_id, last_seen_at desc);

create table if not exists offer_progress (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  offer_id text not null,
  status text not null default 'started',
  source text not null default 'web',
  external_txn_id text,
  started_at timestamptz not null default now(),
  completed_at timestamptz,
  payout_cents bigint not null default 0,
  meta jsonb not null default '{}'::jsonb
);
create unique index if not exists offer_progress_once_idx
  on offer_progress (account_id, offer_id) where external_txn_id is null;
create unique index if not exists offer_progress_txn_idx
  on offer_progress (offer_id, external_txn_id) where external_txn_id is not null;
create index if not exists offer_progress_account_idx on offer_progress (account_id, completed_at desc);

create table if not exists ledger (
  id bigserial primary key,
  account_id uuid not null references accounts(id) on delete cascade,
  kind text not null,
  amount_cents bigint not null,
  balance_after_cents bigint not null,
  description text not null,
  ref_id text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists ledger_account_idx on ledger (account_id, created_at desc);

create table if not exists withdrawals (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  amount_cents bigint not null check (amount_cents > 0),
  currency text not null,
  network text not null,
  address text not null,
  status text not null default 'queued',
  stage text not null default 'queued',
  nowpayments_payout_id text,
  nowpayments_withdrawal_id text,
  tx_hash text,
  fee_cents bigint not null default 0,
  crypto_amount numeric(28, 12),
  crypto_rate numeric(28, 12),
  failure_reason text,
  idempotency_key text,
  requested_ip text,
  demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);
create unique index if not exists withdrawals_idempotency_idx
  on withdrawals (account_id, idempotency_key) where idempotency_key is not null;
create index if not exists withdrawals_account_idx on withdrawals (account_id, created_at desc);

create table if not exists withdrawal_events (
  id bigserial primary key,
  withdrawal_id uuid not null references withdrawals(id) on delete cascade,
  status text not null,
  message text not null,
  source text not null default 'system',
  created_at timestamptz not null default now()
);
create index if not exists withdrawal_events_idx on withdrawal_events (withdrawal_id, id);

create table if not exists notifications (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null,
  url text,
  icon text,
  priority text not null default 'normal',
  dedupe_key text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists notifications_dedupe_idx
  on notifications (account_id, dedupe_key) where dedupe_key is not null;
create index if not exists notifications_account_idx on notifications (account_id, created_at desc);

create table if not exists notification_prefs (
  account_id uuid primary key references accounts(id) on delete cascade,
  login_alerts boolean not null default true,
  cashout_updates boolean not null default true,
  offer_updates boolean not null default true,
  bonus_alerts boolean not null default true,
  marketing boolean not null default false,
  push_enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists push_subscriptions_account_idx on push_subscriptions (account_id);

create table if not exists events (
  id bigserial primary key,
  account_id uuid references accounts(id) on delete cascade,
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists events_account_idx on events (account_id, id);

create table if not exists rate_limits (
  key text primary key,
  window_start timestamptz not null default now(),
  count integer not null default 0
);

create table if not exists tracked_links (
  code text primary key,
  campaign text not null,
  platform text,
  target_path text not null default '/download',
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists link_clicks (
  id bigserial primary key,
  code text not null,
  account_id uuid references accounts(id) on delete set null,
  ip text,
  user_agent text,
  referrer text,
  created_at timestamptz not null default now(),
  converted_at timestamptz
);
create index if not exists link_clicks_code_idx on link_clicks (code, created_at desc);

create table if not exists app_events (
  id bigserial primary key,
  account_id uuid not null references accounts(id) on delete cascade,
  campaign text not null,
  platform text not null default 'web',
  event text not null,
  level integer,
  version text,
  tracking_id text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists app_events_account_idx on app_events (account_id, created_at desc);
create unique index if not exists app_events_dedupe_idx
  on app_events (account_id, campaign, event, level, tracking_id);

create table if not exists audit_log (
  id bigserial primary key,
  account_id uuid references accounts(id) on delete set null,
  action text not null,
  ip text,
  user_agent text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists audit_log_account_idx on audit_log (account_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Engagement, engagement rewards, saved data, push analytics and support
-- ---------------------------------------------------------------------------
alter table notification_prefs add column if not exists quiet_hours_enabled boolean not null default false;
alter table notification_prefs add column if not exists quiet_hours_start integer not null default 22;
alter table notification_prefs add column if not exists quiet_hours_end integer not null default 8;
alter table notification_prefs add column if not exists timezone text not null default 'UTC';

create table if not exists daily_checkins (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  checkin_date date not null default current_date,
  cycle_day integer not null,
  amount_cents bigint not null,
  created_at timestamptz not null default now(),
  unique (account_id, checkin_date)
);

create table if not exists saved_offers (
  account_id uuid not null references accounts(id) on delete cascade,
  offer_id text not null,
  created_at timestamptz not null default now(),
  primary key (account_id, offer_id)
);

create table if not exists wallet_addresses (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  currency text not null,
  address text not null,
  label text,
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  unique (account_id, currency, address)
);
create index if not exists wallet_addresses_account_idx on wallet_addresses (account_id, created_at desc);

create table if not exists mission_claims (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  mission_key text not null,
  period_start date not null,
  amount_cents bigint not null,
  created_at timestamptz not null default now(),
  unique (account_id, mission_key, period_start)
);

create table if not exists achievement_unlocks (
  account_id uuid not null references accounts(id) on delete cascade,
  achievement_key text not null,
  unlocked_at timestamptz not null default now(),
  primary key (account_id, achievement_key)
);

create table if not exists push_deliveries (
  id bigserial primary key,
  account_id uuid references accounts(id) on delete cascade,
  endpoint_hash text not null,
  title text not null,
  body text,
  url text,
  status text not null,
  status_code integer,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists push_deliveries_account_idx on push_deliveries (account_id, created_at desc);

create table if not exists support_tickets (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  subject text not null,
  message text not null,
  category text not null default 'general',
  status text not null default 'open',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists support_tickets_account_idx on support_tickets (account_id, created_at desc);
