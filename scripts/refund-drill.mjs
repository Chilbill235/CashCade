// End-to-end refund drill. Creates a stranded live withdrawal for one account,
// then delivers the same NOWPayments FAILED callback twice (signed like the real
// IPN) and verifies that funds, ledger, user notification and owner alert all
// fire exactly once. Every row it writes is removed again, and the account
// balances are restored to their pre-drill snapshot.
//
//   npm run refund:drill -- [username]
//
import { createHmac, randomBytes } from 'node:crypto';
import pg from 'pg';
import { loadEnv } from './env.mjs';

loadEnv();

const username = process.argv[2] || 'demo_earner';
const appUrl = (process.env.APP_URL || 'http://localhost:3000').replace(/\/$/, '');
const secret = process.env.NOWPAYMENTS_IPN_SECRET?.trim();
if (!secret) {
  console.error('✗ NOWPAYMENTS_IPN_SECRET is missing; the drill cannot sign its callback.');
  process.exit(1);
}

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

const sortJsonKeys = (value) => {
  if (Array.isArray(value)) return value.map(sortJsonKeys);
  if (value && typeof value === 'object') {
    return Object.keys(value)
      .sort()
      .reduce((acc, key) => {
        acc[key] = sortJsonKeys(value[key]);
        return acc;
      }, {});
  }
  return value;
};

async function postIpn(payload) {
  const raw = JSON.stringify(sortJsonKeys(payload));
  const signature = createHmac('sha512', secret).update(raw).digest('hex');
  const response = await fetch(`${appUrl}/api/nowpayments/ipn`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-nowpayments-sig': signature },
    body: raw,
  });
  return { status: response.status, json: await response.json().catch(() => ({})) };
}

let withdrawalId = null;
let payoutId = null;
let accountId = null;
let snapshot = null;
let failed = false;

try {
  await client.connect();

  const account = await client.query(
    `select id, username, balance_cents::float8 as balance_cents,
            total_cashed_out_cents::float8 as total_cashed_out_cents, cashout_count
       from accounts where username = $1 limit 1`,
    [username],
  );
  if (!account.rows.length) throw new Error(`Account ${username} not found.`);
  accountId = account.rows[0].id;
  snapshot = account.rows[0];

  const amountCents = 137;
  payoutId = `drill_${randomBytes(6).toString('hex')}`;
  const npWithdrawalId = `drillw_${randomBytes(6).toString('hex')}`;

  // A live row, exactly as if createPayout had accepted it but the provider
  // later failed. The balance deduction mirrors requestWithdrawal.
  const inserted = await client.query(
    `insert into withdrawals
       (account_id, amount_cents, currency, network, address, status, stage,
        nowpayments_payout_id, nowpayments_withdrawal_id, requested_ip, demo)
     values ($1, $2, 'usdttrc20', 'TRC20', 'TDrillAddress000000000000000000000000', 'processing', 'processing',
             $3, $4, '127.0.0.1', false)
     returning id`,
    [accountId, amountCents, payoutId, npWithdrawalId],
  );
  withdrawalId = inserted.rows[0].id;

  await client.query(`update accounts set balance_cents = balance_cents - $2::bigint where id = $1`, [
    accountId,
    amountCents,
  ]);

  const payload = {
    id: npWithdrawalId,
    batch_withdrawal_id: payoutId,
    status: 'FAILED',
    hash: null,
    error: 'Refund drill: provider rejected the payout',
    unique_external_id: withdrawalId,
  };

  const first = await postIpn(payload);
  const second = await postIpn(payload);
  console.log('first callback ', first.status, JSON.stringify(first.json));
  console.log('second callback', second.status, JSON.stringify(second.json));

  const row = await client.query(`select status, failure_reason from withdrawals where id = $1`, [withdrawalId]);
  const balance = await client.query(`select balance_cents::float8 as balance_cents from accounts where id = $1`, [accountId]);
  const ledger = await client.query(
    `select count(*)::int as count, coalesce(sum(amount_cents), 0)::float8 as total
       from ledger where account_id = $1 and ref_id = $2 and kind = 'adjustment'`,
    [accountId, withdrawalId],
  );
  const notifications = await client.query(
    `select count(*)::int as count from notifications
      where account_id = $1 and url = $2 and title = 'Withdrawal refunded'`,
    [accountId, `/dashboard/withdrawals/${withdrawalId}`],
  );
  const alerts = await client.query(
    `select count(*)::int as count from owner_alerts where url = $1 and kind = 'payout_failed'`,
    [`/dashboard/withdrawals/${withdrawalId}`],
  );

  const checks = [
    ['first callback applied', first.status === 200 && first.json.applied === true],
    ['retry was a no-op', second.status === 200 && second.json.applied === false],
    ['withdrawal failed', row.rows[0]?.status === 'failed'],
    ['balance restored once', Number(balance.rows[0]?.balance_cents) === Number(snapshot.balance_cents)],
    ['one refund ledger entry', ledger.rows[0]?.count === 1 && Number(ledger.rows[0]?.total) === amountCents],
    ['one refund notification', notifications.rows[0]?.count === 1],
    ['one owner alert', alerts.rows[0]?.count === 1],
  ];
  for (const [label, ok] of checks) {
    console.log(`${ok ? '✓' : '✗'} ${label}`);
    if (!ok) failed = true;
  }
} catch (error) {
  failed = true;
  console.error('✗ drill error:', error instanceof Error ? error.message : error);
} finally {
  try {
    if (client && withdrawalId) {
      await client.query(`delete from notifications where url = $1`, [`/dashboard/withdrawals/${withdrawalId}`]);
      await client.query(`delete from owner_alerts where url = $1`, [`/dashboard/withdrawals/${withdrawalId}`]);
      await client.query(`delete from ledger where ref_id = $1`, [withdrawalId]);
      await client.query(`delete from withdrawal_events where withdrawal_id = $1`, [withdrawalId]);
      await client.query(`delete from withdrawals where id = $1`, [withdrawalId]);
      await client.query(`delete from audit_log where meta->>'payoutId' = $1`, [payoutId]);
    }
    if (client && accountId && snapshot) {
      await client.query(
        `update accounts
            set balance_cents = $2::bigint,
                total_cashed_out_cents = $3::bigint,
                cashout_count = $4::int,
                updated_at = now()
          where id = $1`,
        [accountId, snapshot.balance_cents, snapshot.total_cashed_out_cents, snapshot.cashout_count],
      );
    }
    console.log('cleanup complete');
  } catch (cleanupError) {
    failed = true;
    console.error('✗ cleanup failed:', cleanupError instanceof Error ? cleanupError.message : cleanupError);
  }
  await client.end().catch(() => undefined);
  process.exit(failed ? 1 : 0);
}
