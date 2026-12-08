import { randomBytes } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { Client } from 'pg';
import { loadEnv } from './env.mjs';

loadEnv();

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL is missing. Copy .env.example to .env first.');
  process.exit(1);
}

const client = new Client({
  connectionString,
  ssl: connectionString.includes('sslmode=require') || connectionString.includes('neon.tech')
    ? { rejectUnauthorized: false }
    : undefined,
});

const DEMO_EMAIL = 'demo@cashcade.gg';
const DEMO_PASSWORD = 'cashcade123';

const LINKS = [
  { code: 'app-android', campaign: 'app-android', platform: 'android', target: '/download' },
  { code: 'app-ios', campaign: 'app-ios', platform: 'ios', target: '/download' },
  { code: 'app-desktop', campaign: 'app-desktop', platform: 'desktop', target: '/download' },
];

const EARNINGS = [
  { offer: 'streaming-pulse', days: 9, cents: 125, title: 'Streaming habits pulse · PulsePanel' },
  { offer: 'cart-checkout', days: 8, cents: 210, title: 'Retail checkout study · CartLab' },
  { offer: 'brand-recall', days: 8, cents: 85, title: 'Brand recall sprint · RecallIQ' },
  { offer: 'galaxy-run', days: 7, cents: 340, title: 'Galaxy Run — reach level 5 · Nebula Games' },
  { offer: 'finch-bank', days: 6, cents: 475, title: 'Finch Bank account demo · Finch' },
  { offer: 'wallet-101', days: 5, cents: 160, title: 'Self-custody wallet 101 · Cashcade Academy' },
  { offer: 'quickbite-trial', days: 4, cents: 520, title: 'QuickBite trial order · QuickBite' },
  { offer: 'fitloop-challenge', days: 2, cents: 650, title: 'FitLoop 7-day challenge · FitLoop' },
  { offer: 'vaultcard-prequal', days: 1, cents: 800, title: 'VaultCard pre-qualification · VaultCard' },
];

const TOTAL_EARNED = EARNINGS.reduce((sum, entry) => sum + entry.cents, 0);
const CASHED_OUT = 585;
const BALANCE = TOTAL_EARNED - CASHED_OUT;

try {
  await client.connect();

  for (const link of LINKS) {
    await client.query(
      `insert into tracked_links (code, campaign, platform, target_path)
       values ($1, $2, $3, $4)
       on conflict (code) do nothing`,
      [link.code, link.campaign, link.platform, link.target],
    );
  }
  console.log('✓ tracked links ready');

  const existing = await client.query(`select id from accounts where lower(email) = lower($1)`, [DEMO_EMAIL]);
  if (existing.rows.length) {
    console.log(`• demo account already exists (${DEMO_EMAIL}) — skipping rewards seed`);
  } else {
    const hash = await bcrypt.hash(DEMO_PASSWORD, 11);
    const account = await client.query(
      `insert into accounts (
         email, username, password_hash, country, avatar_seed, referral_code,
         balance_cents, lifetime_earned_cents, total_cashed_out_cents, cashout_count,
         xp, streak_days, last_reward_at, last_login_at
       ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12, now() - interval '1 day', now())
       returning id`,
      [
        DEMO_EMAIL,
        'demo_earner',
        hash,
        'US',
        'mint',
        'DEMO2026',
        BALANCE,
        TOTAL_EARNED,
        CASHED_OUT,
        1,
        Math.round(TOTAL_EARNED / 10),
        4,
      ],
    );
    const accountId = account.rows[0].id;
    await client.query(`insert into notification_prefs (account_id) values ($1) on conflict do nothing`, [accountId]);

    let running = 0;
    for (const entry of EARNINGS) {
      running += entry.cents;
      const createdAt = new Date(Date.now() - entry.days * 86_400_000);
      await client.query(
        `insert into ledger (account_id, kind, amount_cents, balance_after_cents, description, ref_id, created_at)
         values ($1, 'earning', $2, $3, $4, $5, $6)`,
        [accountId, entry.cents, running, entry.title, entry.offer, createdAt],
      );
      await client.query(
        `insert into offer_progress (account_id, offer_id, status, source, started_at, completed_at, payout_cents)
         values ($1, $2, 'completed', 'seed', $3, $3, $4)
         on conflict do nothing`,
        [accountId, entry.offer, createdAt, entry.cents],
      );
    }

    const withdrawalId = (
      await client.query(
        `insert into withdrawals (
           account_id, amount_cents, currency, network, address, status, stage,
           tx_hash, crypto_amount, created_at, updated_at, completed_at
         ) values ($1,$2,'usdttrc20','TRC20',$3,'completed','confirmed',$4,$5,
           now() - interval '3 days', now() - interval '3 days' + interval '4 minutes', now() - interval '3 days' + interval '4 minutes')
         returning id`,
        [
          accountId,
          CASHED_OUT,
          'TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE',
          randomBytes(32).toString('hex'),
          CASHED_OUT / 100,
        ],
      )
    ).rows[0].id;

    await client.query(
      `insert into ledger (account_id, kind, amount_cents, balance_after_cents, description, ref_id, created_at)
       values ($1, 'cashout', $2, $3, 'Crypto cashout · USDT TRC20', $4, now() - interval '3 days')`,
      [accountId, -CASHED_OUT, BALANCE, withdrawalId],
    );

    for (const [status, message, offset] of [
      ['queued', 'Withdrawal requested for $5.85 in USDT (TRC20).', 0],
      ['processing', 'Payout is being signed.', 1],
      ['sent', 'Payout broadcast to the blockchain.', 2],
      ['completed', 'Confirmed on-chain.', 4],
    ]) {
      await client.query(
        `insert into withdrawal_events (withdrawal_id, status, message, source, created_at)
         values ($1, $2, $3, 'nowpayments', now() - interval '3 days' + ($4::int * interval '1 minute'))`,
        [withdrawalId, status, message, offset],
      );
    }

    const notes = [
      ['system', 'Welcome to Cashcade', 'Your offer wall is live. Complete your first offer to unlock your $10 cashout.', '/dashboard/offers', 9, 'normal'],
      ['offer', '+$8.00 credited', 'VaultCard pre-qualification was approved by VaultCard.', '/dashboard/rewards', 1, 'normal'],
      ['cashout', 'Cashout confirmed on-chain', '$5.85 in USDT (TRC20) reached your wallet.', `/dashboard/withdrawals/${withdrawalId}`, 3, 'high'],
      ['login', 'New device signed in', 'Chrome on Windows · 203.0.113.24. If this was not you, revoke the session in Settings.', '/dashboard/settings?tab=security', 2, 'high'],
    ];
    for (const [type, title, body, url, days, priority] of notes) {
      await client.query(
        `insert into notifications (account_id, type, title, body, url, priority, created_at)
         values ($1,$2,$3,$4,$5,$6, now() - ($7::int * interval '1 day'))`,
        [accountId, type, title, body, url, priority, days],
      );
    }

    console.log('✓ demo account seeded');
    console.log(`  email:    ${DEMO_EMAIL}`);
    console.log(`  password: ${DEMO_PASSWORD}`);
    console.log(`  balance:  $${(BALANCE / 100).toFixed(2)} · lifetime $${(TOTAL_EARNED / 100).toFixed(2)}`);
  }
} catch (error) {
  console.error('✗ seed failed:', error.message);
  process.exitCode = 1;
} finally {
  await client.end().catch(() => undefined);
}
