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
  totp_secret text,
  totp_enabled boolean not null default false,
  totp_confirmed_at timestamptz,
  totp_backup_codes jsonb not null default '[]'::jsonb,
  phone_number text,
  phone_verified boolean not null default false,
  phone_verified_at timestamptz,
  telegram_chat_id text,
  telegram_username text,
  telegram_verified_at timestamptz,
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
  promo_emails boolean not null default false,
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

-- Which browser/device a subscription belongs to. Sign-in approvals are pushed
-- only to the device that is already signed in, never to the browser asking.
alter table push_subscriptions add column if not exists device_id text;
-- Readable identity ("Chrome on Windows", "Safari on iPhone") so the account
-- owner can see exactly which devices receive pushes, and approvals can say
-- which device is asking.
alter table push_subscriptions add column if not exists device_label text;
alter table push_subscriptions add column if not exists platform text;
create index if not exists push_subscriptions_device_idx on push_subscriptions (account_id, device_id);

-- APNs tokens for the native iOS app (Capacitor shell). Created lazily by lib/native-push.ts as well.
create table if not exists native_push_tokens (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  token text not null unique,
  platform text not null default 'ios',
  device_id text,
  device_label text,
  user_agent text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists native_push_tokens_account_idx on native_push_tokens (account_id);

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
-- Where an event came from. Only signed SDK and partner postback rows are
-- proof of an install. Browser-reported rows are telemetry and never pay out.
alter table app_events add column if not exists source text not null default 'client';

-- Optional 2FA/Telegram columns for older databases (also healed lazily at runtime).
alter table accounts add column if not exists totp_secret text;
alter table accounts add column if not exists totp_enabled boolean not null default false;
alter table accounts add column if not exists totp_confirmed_at timestamptz;
alter table accounts add column if not exists totp_backup_codes jsonb not null default '[]'::jsonb;
alter table accounts add column if not exists phone_number text;
alter table accounts add column if not exists phone_verified boolean not null default false;
alter table accounts add column if not exists phone_verified_at timestamptz;
alter table accounts add column if not exists telegram_chat_id text;
alter table accounts add column if not exists telegram_username text;
alter table accounts add column if not exists telegram_verified_at timestamptz;
create table if not exists telegram_verifications (
  id bigserial primary key,
  account_id uuid not null references accounts(id) on delete cascade,
  code_hash text,
  link_token text,
  attempts integer not null default 0,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists telegram_verifications_link_token_idx
  on telegram_verifications (link_token) where link_token is not null;
create index if not exists telegram_verifications_account_idx on telegram_verifications (account_id, created_at desc);
create table if not exists telegram_login_tokens (
  id bigserial primary key,
  token text not null unique,
  status text not null default 'pending',
  account_id uuid references accounts(id) on delete cascade,
  telegram_chat_id text,
  telegram_username text,
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists telegram_login_tokens_status_idx
  on telegram_login_tokens (status, expires_at);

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
alter table notification_prefs add column if not exists weekly_goal_cents bigint not null default 0;
alter table notification_prefs add column if not exists login_approval_enabled boolean not null default true;
-- Sponsored breaks are opt-out. Turning them off also switches off the daily
-- sponsored reward, so the choice is about ads, not about free money.
alter table notification_prefs add column if not exists sponsored_ads boolean not null default true;
alter table notification_prefs add column if not exists promo_emails boolean not null default false;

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

-- One row per delivered account email so IPN + poll callbacks never send the
-- same payout email twice. Created lazily by lib/account-emails.ts too.
create table if not exists email_events (
  key text primary key,
  created_at timestamptz not null default now()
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

-- Live support desk upgrade (idempotent, preserves legacy ticket rows).
alter table support_tickets add column if not exists ticket_number text;
alter table support_tickets add column if not exists user_id uuid references accounts(id) on delete cascade;
alter table support_tickets add column if not exists priority text not null default 'normal';
alter table support_tickets add column if not exists assigned_agent_id uuid references accounts(id) on delete set null;
alter table support_tickets add column if not exists assigned_agent_name text;
alter table support_tickets add column if not exists assigned_agent_role text;
alter table support_tickets add column if not exists linked_withdrawal_id uuid;
alter table support_tickets add column if not exists linked_offer_id text;
alter table support_tickets add column if not exists tags jsonb not null default '[]'::jsonb;
alter table support_tickets add column if not exists first_response_at timestamptz;
alter table support_tickets add column if not exists resolved_at timestamptz;
alter table support_tickets add column if not exists closed_at timestamptz;
alter table support_tickets add column if not exists last_message_at timestamptz not null default now();
alter table support_tickets add column if not exists last_message_preview text;
alter table support_tickets add column if not exists unread_by_staff integer not null default 1;
alter table support_tickets add column if not exists unread_by_user integer not null default 0;
alter table support_tickets add column if not exists csat_score smallint;
alter table support_tickets add column if not exists csat_comment text;
update support_tickets set user_id = account_id where user_id is null and account_id is not null;
update support_tickets set message = '' where message is null;
update support_tickets set ticket_number = 'SUP-' || upper(substr(replace(id::text, '-', ''), 1, 6)) where ticket_number is null;
alter table support_tickets alter column account_id drop not null;
alter table support_tickets alter column message drop not null;
alter table support_tickets alter column message set default '';
create unique index if not exists support_tickets_number_key on support_tickets (ticket_number) where ticket_number is not null;
create index if not exists support_tickets_user_idx on support_tickets (user_id, created_at desc);
create index if not exists support_tickets_last_message_idx on support_tickets (last_message_at desc);
create index if not exists support_tickets_status_idx on support_tickets (status, last_message_at desc);
create index if not exists support_tickets_assigned_idx on support_tickets (assigned_agent_id, status);

create table if not exists support_messages (
  id uuid primary key default gen_random_uuid(),
  ticket_id uuid not null references support_tickets(id) on delete cascade,
  sender_id uuid references accounts(id) on delete set null,
  sender_name text not null default 'System',
  sender_role text not null default 'system',
  message_type text not null default 'text',
  body text not null,
  attachments jsonb not null default '[]'::jsonb,
  meta jsonb not null default '{}'::jsonb,
  client_nonce text,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists support_messages_ticket_idx on support_messages (ticket_id, created_at asc);
create index if not exists support_messages_delta_idx on support_messages (updated_at);
create unique index if not exists support_messages_nonce_key on support_messages (ticket_id, client_nonce) where client_nonce is not null;

create table if not exists support_presence (
  ticket_id uuid not null references support_tickets(id) on delete cascade,
  user_id uuid not null references accounts(id) on delete cascade,
  user_name text not null,
  user_role text not null,
  is_typing boolean not null default false,
  typing_mode text not null default 'reply',
  last_seen_at timestamptz not null default now(),
  primary key (ticket_id, user_id)
);
create index if not exists support_presence_seen_idx on support_presence (last_seen_at desc);

create table if not exists support_macros (
  id uuid primary key default gen_random_uuid(),
  shortcut text unique not null,
  title text not null,
  category text not null default 'General',
  body_template text not null,
  set_status text,
  created_by uuid references accounts(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists support_audit_logs (
  id bigserial primary key,
  ticket_id uuid not null references support_tickets(id) on delete cascade,
  actor_id uuid references accounts(id) on delete set null,
  actor_name text not null,
  actor_role text not null,
  action text not null,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists support_audit_ticket_idx on support_audit_logs (ticket_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Roles, moderation, fraud telemetry and IP bans
-- ---------------------------------------------------------------------------
alter table accounts add column if not exists role text not null default 'user';
alter table accounts add column if not exists status_reason text;
alter table accounts add column if not exists status_until timestamptz;
alter table accounts add column if not exists google_id text;
create unique index if not exists accounts_google_id_key on accounts (google_id) where google_id is not null;
-- Google-created accounts start without a password of their own; the dashboard
-- prompts them to set one so they are not locked to a single sign-in method.
alter table accounts add column if not exists password_set boolean not null default true;

-- Every offer interaction is logged with the network it came from. Reports are
-- built from this table: one IP touching many accounts is the fraud signal.
create table if not exists offer_events (
  id bigserial primary key,
  account_id uuid references accounts(id) on delete cascade,
  offer_id text not null,
  kind text not null,
  ip text,
  user_agent text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists offer_events_ip_idx on offer_events (ip, created_at desc);
create index if not exists offer_events_account_idx on offer_events (account_id, created_at desc);
create index if not exists offer_events_offer_idx on offer_events (offer_id, created_at desc);

create table if not exists ip_bans (
  ip text primary key,
  reason text not null default 'Offer policy violation',
  created_by uuid references accounts(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz
);
create index if not exists ip_bans_expiry_idx on ip_bans (expires_at);

create table if not exists mod_actions (
  id bigserial primary key,
  admin_id uuid references accounts(id) on delete set null,
  target_account_id uuid references accounts(id) on delete set null,
  action text not null,
  reason text,
  ip text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists mod_actions_admin_idx on mod_actions (admin_id, created_at desc);
create index if not exists mod_actions_target_idx on mod_actions (target_account_id, created_at desc);

-- Owner-only alert feed: signups, payout requests/failures, fraud signals and
-- moderator actions. Kept separate from user notifications so reading them does
-- not touch anyone's notification prefs, and unread counts stay owner-scoped.
create table if not exists owner_alerts (
  id bigserial primary key,
  kind text not null,
  severity text not null default 'info',
  title text not null,
  body text not null,
  url text,
  account_id uuid references accounts(id) on delete set null,
  dedupe_key text,
  meta jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists owner_alerts_dedupe_key on owner_alerts (dedupe_key) where dedupe_key is not null;
create index if not exists owner_alerts_created_idx on owner_alerts (created_at desc);
create index if not exists owner_alerts_unread_idx on owner_alerts (read_at) where read_at is null;

-- App Store offers: one row per tracked install attempt. The token is stored
-- as a hash because it is the only bearer secret in the redirect URL.
create table if not exists app_install_sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  offer_id text not null,
  token_hash text not null unique,
  store_url text not null,
  status text not null default 'started',
  started_at timestamptz not null default now(),
  clicked_at timestamptz,
  verified_at timestamptz,
  ip text,
  user_agent text,
  meta jsonb not null default '{}'::jsonb
);
create index if not exists app_install_sessions_account_idx on app_install_sessions (account_id, started_at desc);
create index if not exists app_install_sessions_offer_idx on app_install_sessions (offer_id, started_at desc);

-- Live page presence. Push is suppressed while a signed-in tab is visible and
-- focused. Toasts are suppressed while it is hidden or unfocused.
create table if not exists account_presence (
  account_id uuid not null references accounts(id) on delete cascade,
  tab_id text not null default 'legacy',
  visible boolean not null default false,
  focused boolean not null default false,
  path text,
  last_seen_at timestamptz not null default now(),
  primary key (account_id, tab_id)
);

-- Upgrade older single-row presence tables without losing the latest row.
alter table account_presence add column if not exists tab_id text not null default 'legacy';
alter table account_presence drop constraint if exists account_presence_pkey;
alter table account_presence add primary key (account_id, tab_id);

-- Installed PWA devices. One bonus per account, not per device.
create table if not exists pwa_devices (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  install_id text not null,
  platform text not null default 'web',
  installed_at timestamptz,
  first_open_at timestamptz,
  last_open_at timestamptz,
  awarded_cents integer not null default 0,
  user_agent text,
  created_at timestamptz not null default now(),
  unique (account_id, install_id)
);
create index if not exists pwa_devices_account_idx on pwa_devices (account_id, last_open_at desc);

-- Device identity and network intelligence. A device id is a client UUID
-- stored locally. The fingerprint is a server-side hash of browser/device
-- characteristics. Neither is trusted on its own, but both make multi-account
-- abuse and ban evasion much harder.
create table if not exists device_profiles (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  device_id text not null,
  fingerprint text,
  user_agent text,
  platform text,
  timezone text,
  language text,
  screen text,
  touch boolean,
  memory numeric,
  ip text,
  country text,
  proxy boolean not null default false,
  hosting boolean not null default false,
  vpn boolean not null default false,
  risk_score integer not null default 0,
  blocked boolean not null default false,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  unique (account_id, device_id)
);
create index if not exists device_profiles_device_idx on device_profiles (device_id, last_seen_at desc);
create index if not exists device_profiles_fingerprint_idx on device_profiles (fingerprint);
create index if not exists device_profiles_ip_idx on device_profiles (ip, last_seen_at desc);

create table if not exists ip_intel (
  ip text primary key,
  country text,
  region text,
  city text,
  asn text,
  org text,
  proxy boolean not null default false,
  hosting boolean not null default false,
  vpn boolean not null default false,
  raw jsonb not null default '{}'::jsonb,
  checked_at timestamptz not null default now()
);

create table if not exists device_bans (
  device_id text primary key,
  fingerprint text,
  reason text not null default 'Fraud / ban evasion',
  created_by uuid references accounts(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz
);
create index if not exists device_bans_fingerprint_idx on device_bans (fingerprint) where fingerprint is not null;

alter table sessions add column if not exists device_id text;
alter table sessions add column if not exists fingerprint text;
alter table sessions add column if not exists ip_country text;
alter table sessions add column if not exists vpn_suspected boolean not null default false;

-- Device-to-device sign-in approvals. A brand-new device may only finish
-- signing in after a session that is already signed in confirms the request.
-- The token is stored hashed because it is a bearer secret in push payloads.
create table if not exists login_approvals (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  token_hash text not null unique,
  device_label text,
  user_agent text,
  ip text,
  status text not null default 'pending',
  resolved_by_session uuid references sessions(id) on delete set null,
  resolved_at timestamptz,
  claimed_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
-- The requesting device's fingerprint is carried through the approval so the
-- session created on the other side is attributable to a real device profile.
alter table login_approvals add column if not exists device jsonb;
create index if not exists login_approvals_account_idx on login_approvals (account_id, created_at desc);
create index if not exists login_approvals_pending_idx on login_approvals (account_id) where status = 'pending';

-- YouTube watch sessions. Elapsed time is wall-clock server time, and
-- watched seconds only advance when heartbeats report forward playback.
create table if not exists video_sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  offer_id text not null,
  token_hash text not null unique,
  video_id text not null,
  video_title text not null,
  required_seconds integer not null,
  watched_seconds integer not null default 0,
  last_position_seconds numeric(10, 2),
  status text not null default 'started',
  started_at timestamptz not null default now(),
  last_heartbeat_at timestamptz,
  completed_at timestamptz,
  ip text,
  user_agent text
);
-- Small shared key/value store for state that must outlive a serverless
-- instance (payout-auth cooldown and cached probe result).
create table if not exists passkeys (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  credential_id text not null unique,
  public_key text not null,
  counter bigint not null default 0,
  transports jsonb not null default '[]'::jsonb,
  device_type text,
  backed_up boolean not null default false,
  name text not null default 'Passkey',
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists passkeys_account_idx on passkeys (account_id, created_at desc);

create table if not exists provider_state (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create index if not exists video_sessions_account_idx on video_sessions (account_id, started_at desc);
create index if not exists video_sessions_offer_idx on video_sessions (offer_id, started_at desc);

-- Sponsored ad breaks. Duration and reward live server-side. A claim is only
-- accepted after the full watch window with a fresh heartbeat, and the partial
-- unique index allows exactly one paid break per account per UTC day.
create table if not exists ad_break_sessions (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  required_seconds integer not null default 30,
  reward_cents integer not null default 20,
  status text not null default 'watching',
  started_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  claimed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists ad_break_sessions_account_idx on ad_break_sessions (account_id, created_at desc);
create unique index if not exists ad_break_sessions_daily_key
  on ad_break_sessions (account_id, ((claimed_at at time zone 'utc')::date))
  where claimed_at is not null;

-- Single-use password reset links. Only the SHA-256 hash of the link token is
-- stored; the plaintext token exists only in the emailed URL.
create table if not exists password_resets (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references accounts(id) on delete cascade,
  token_hash text not null unique,
  requested_ip text,
  requested_user_agent text,
  requested_device jsonb not null default '{}'::jsonb,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists password_resets_account_idx on password_resets (account_id, created_at desc);
create index if not exists password_resets_expiry_idx on password_resets (expires_at) where used_at is null;

-- Promo email rewards. Each link is claimable once per account, with an optional
-- global claim cap and expiry so a forwarded email cannot drain the balance.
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
);
create table if not exists promo_claims (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references promo_campaigns(id) on delete cascade,
  account_id uuid not null references accounts(id) on delete cascade,
  amount_cents integer not null,
  claimed_at timestamptz not null default now(),
  unique (campaign_id, account_id)
);
create index if not exists promo_claims_account_idx on promo_claims (account_id, claimed_at desc);
